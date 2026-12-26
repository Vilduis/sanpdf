import { appendAll } from "../../shared/append-all.js";
import { DEFAULT_GAP } from "../../shared/defaults.js";
import { TOLERANCE, fitsWithin } from "../../shared/numbers.js";
import { resolveInsets } from "../../shared/spacing.js";
import { orientedSize } from "../model.js";
import type { PageDefinition } from "../model.js";
import { fragmentHeight, fullRow, linesThatFit, rowFragment, stack, textFragment, translate } from "./blocks.js";
import { measure } from "./measure.js";
import { assertNever } from "../../shared/assert.js";
import { LayoutError } from "./types.js";
import type { Block, Command, FlowItem, MeasureContext, PagePlan, TableItem, TableRow, TextItem } from "./types.js";

interface FlowPage {
  readonly flow: readonly Command[];
  readonly overlay: readonly Command[];
}

function isSpacer(item: Block): boolean {
  return item.commands.length === 0;
}

function isRowSpanGroup(row: TableRow): boolean {
  return row.heights.length > 1;
}

class PageFlow {
  private commands: Command[] = [];
  private overlay: Command[] = [];
  private cursor = 0;
  readonly pages: FlowPage[] = [];
  constructor(private readonly capacity: number) {}

  private current(): FlowPage { return { flow: this.commands, overlay: this.overlay }; }

  private hasContent(): boolean { return this.commands.length > 0 || this.overlay.length > 0; }

  private fits(height: number): boolean { return fitsWithin(this.cursor + height, this.capacity); }

  private fitsOnEmptyPage(height: number): boolean { return fitsWithin(height, this.capacity); }

  private newPage(): void {
    this.pages.push(this.current());
    this.commands = [];
    this.overlay = [];
    this.cursor = 0;
  }

  private check(height: number, path: string): void {
    if (!this.fitsOnEmptyPage(height)) throw new LayoutError(path,
      `El bloque necesita ${height.toFixed(2)} pt de alto; hay ${this.capacity.toFixed(2)} pt disponibles por página.`);
  }

  private place(block: Block): void {
    appendAll(this.commands, translate(block.commands, 0, this.cursor));
    this.cursor += block.height;
  }

  private atomic(block: Block, path: string): void {
    this.check(block.height, path);
    if (!this.fits(block.height)) this.newPage();
    this.place(block);
  }

  private text(item: TextItem): void {
    const { layout, padding } = item;
    if (item.keepTogether || !layout.lines.length) {
      this.atomic(textFragment(item), item.path);
      return;
    }
    const minimum = padding.top + padding.bottom + layout.ascent + layout.descent;
    this.check(minimum, item.path);
    let start = 0;
    while (start < layout.lines.length) {
      if (!this.fits(minimum)) this.newPage();
      const count = Math.min(layout.lines.length - start,
        Math.floor((this.capacity - this.cursor - minimum + TOLERANCE) / layout.lineHeight) + 1);
      this.place(textFragment(item, start, count));
      start += count;
      if (start < layout.lines.length) this.newPage();
    }
  }

  private table(item: TableItem): void {
    const { header } = item;
    if (!item.rows.length) { this.atomic(header, `${item.path}.header`); return; }
    const footerHeight = item.rows.slice(item.bodyCount).reduce((sum, row) => sum + fullRow(row).height, 0);
    item.rows.forEach((row, index) => {
      const block = fullRow(row);
      const first = index === 0;
      const isLastBodyRow = index === item.bodyCount - 1;
      const withFooter = isLastBodyRow && this.fitsOnEmptyPage(header.height + block.height + footerHeight) ? footerHeight : 0;
      const needed = block.height + withFooter + (first ? header.height : 0);
      if (this.fits(needed)) {
        if (first) this.place(header);
        this.place(block);
      } else if (this.fitsOnEmptyPage(header.height + block.height + withFooter)) {
        this.newPage();
        this.place(header);
        this.place(block);
      } else if (isRowSpanGroup(row)) {
        this.check(header.height + block.height, `${row.path} (filas combinadas con rowSpan, incluye encabezado)`);
      } else this.splitRow(row, header, first);
    });
  }

  private splitRow(row: TableRow, header: Block, first: boolean): void {
    const minimum = Math.max(0, ...row.cells.map(cell => fragmentHeight(cell.item, Math.min(1, cell.item.layout.lines.length))));
    this.check(header.height + minimum, `${row.path} (incluye encabezado)`);
    const starts = row.cells.map(() => 0);
    const started = (index: number): number => starts[index] ?? 0;
    let withHeader = first;
    for (;;) {
      const room = this.capacity - this.cursor - (withHeader ? header.height : 0);
      const counts = row.cells.map((cell, index) =>
        Math.min(cell.item.layout.lines.length - started(index), linesThatFit(cell.item, room)));
      const pending = row.cells.some((cell, index) => started(index) < cell.item.layout.lines.length);
      if (pending && !counts.some(Boolean)) {
        this.newPage();
        withHeader = true;
        continue;
      }
      if (withHeader) this.place(header);
      this.place(rowFragment(row, starts, counts));
      counts.forEach((count, index) => { starts[index] = started(index) + count; });
      if (row.cells.every((cell, index) => started(index) >= cell.item.layout.lines.length)) return;
      this.newPage();
      withHeader = true;
    }
  }

  run(items: readonly FlowItem[]): readonly FlowPage[] {
    for (const item of items) {
      switch (item.kind) {
        case "text": this.text(item); break;
        case "table": this.table(item); break;
        case "break":
          if (this.cursor > 0 || this.hasContent()) this.newPage();
          break;
        case "atomic":
          if (!isSpacer(item)) this.atomic(item, item.path);
          else if (this.cursor > 0) this.cursor = Math.min(this.capacity, this.cursor + item.height);
          break;
        case "overlay": appendAll(this.overlay, item.commands); break;
        default: assertNever(item, "Elemento de flujo desconocido");
      }
    }
    if (this.hasContent() || !this.pages.length) this.pages.push(this.current());
    return this.pages;
  }
}

function measureSection(definition: PageDefinition, name: "header" | "footer", path: string,
  width: number, context: MeasureContext): Block {
  const node = definition[name];
  if (!node) return { height: 0, commands: [] };
  return stack(measure(node, width, definition.style, `${path}.${name}`, { ...context, inSection: true }));
}

export function paginate(definition: PageDefinition, path: string): PagePlan[] {
  try {
    const [width, height] = orientedSize(definition.size, definition.landscape);
    const margins = resolveInsets(definition.margins);
    const availableWidth = width - margins.left - margins.right;
    if (availableWidth <= 0) throw new Error("Los márgenes no dejan ancho útil.");
    const context: MeasureContext = {
      inSection: false, pageWidth: width, marginRight: margins.right, maxHeight: Infinity, primary: definition.primary,
    };
    const header = measureSection(definition, "header", path, availableWidth, context);
    const footer = measureSection(definition, "footer", path, availableWidth, context);
    const top = margins.top + header.height + (header.height ? DEFAULT_GAP : 0);
    const bottom = height - margins.bottom - footer.height - (footer.height ? DEFAULT_GAP : 0);
    if (bottom <= top) throw new Error("Los márgenes, el encabezado y el pie no dejan altura útil para el contenido.");
    const capacity = bottom - top;
    const items = definition.content
      ? measure(definition.content, availableWidth, definition.style, `${path}.content`, { ...context, maxHeight: capacity })
      : [];
    return new PageFlow(capacity).run(items).map(({ flow, overlay }) => ({ width, height, commands: [
      ...translate(header.commands, margins.left, margins.top),
      ...translate(flow, margins.left, top),
      ...translate(footer.commands, margins.left, height - margins.bottom - footer.height),
      ...overlay,
    ] }));
  } catch (error) {
    if (error instanceof LayoutError) throw error;
    throw new LayoutError(path, error instanceof Error ? error.message : String(error));
  }
}
