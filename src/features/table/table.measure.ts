import { fragmentHeight, fullRow, stack } from "../../composition/engine/blocks.js";
import { columnWidths } from "../../composition/engine/columns.js";
import type { ColumnWidth } from "../../composition/engine/columns.js";
import { LayoutError } from "../../composition/engine/types.js";
import type { FlowItem, TableCell, TableRow } from "../../composition/engine/types.js";
import { contrastingColor, resolveColor } from "../../shared/color.js";
import type { RGBColor } from "../../shared/color.js";
import { positive } from "../../shared/numbers.js";
import { paragraphNode, toSpans } from "../text/text.model.js";
import { measureParagraph } from "../text/text.measure.js";
import type { TextStyle } from "../text/text-style.js";
import { DEFAULT_HEADER_FILL } from "./table.model.js";
import type { Cell, StoredCell, TableNode } from "./table.model.js";

interface RowSet {
  readonly rows: readonly (readonly StoredCell[])[];
  readonly style: TextStyle;
  readonly fill: RGBColor | undefined;
  readonly stripe: RGBColor | undefined;
  readonly textOnFill: RGBColor | undefined;
  readonly path: (first: number, last: number) => string;
}

interface TableContext {
  readonly node: TableNode;
  readonly widths: readonly number[];
  readonly border: RGBColor;
  readonly borderWidth: number;
}

interface RowPosition {
  readonly index: number;
  readonly path: string;
  readonly simple: boolean;
  readonly rowFill: RGBColor | undefined;
}

const MAX_DEDUCED_COLUMNS = 1000;

export function measureTable(node: TableNode, available: number, style: TextStyle, path: string,
  primary: RGBColor | undefined): FlowItem[] {
  const context: TableContext = {
    node, widths: columnWidths(node.widths.length ? node.widths : equalWidths(node), available),
    border: resolveColor(node.border), borderWidth: positive(node.borderWidth, "El grosor del borde de la tabla"),
  };
  if (node.columnAlign.length > context.widths.length) {
    throw new Error(`alignColumns() recibió ${node.columnAlign.length} alineaciones para ${context.widths.length} columnas.`);
  }
  const header = stack(new RowGrouper(context, {
    rows: node.header, style: { ...style, ...node.headerStyle }, fill: resolveColor(node.headerFill ?? primary ?? DEFAULT_HEADER_FILL), stripe: undefined,
    textOnFill: headerTextOnTheme(node, primary),
    path: (first, last) => node.header.length === 1 ? `${path}.header` : `${path}.header[${rowRange(first, last)}]`,
  }).measure().map(group => ({ kind: "atomic" as const, path: group.path, ...fullRow(group) })));
  const body = new RowGrouper(context, {
    rows: node.rows, style, fill: undefined, stripe: node.stripe === undefined ? undefined : resolveColor(node.stripe),
    textOnFill: undefined,
    path: (first, last) => `${path}.row[${rowRange(first, last)}]`,
  }).measure();
  const footer = new RowGrouper(context, {
    rows: node.footer, style: { ...style, ...node.footerStyle }, fill: resolveColor(node.footerFill), stripe: undefined,
    textOnFill: undefined,
    path: (first, last) => `${path}.footer[${rowRange(first, last)}]`,
  }).measure();
  return [{ kind: "table", path, header, rows: [...body, ...footer], bodyCount: body.length }];
}

function headerTextOnTheme(node: TableNode, primary: RGBColor | undefined): RGBColor | undefined {
  if (primary === undefined || node.headerFill !== undefined) return undefined;
  const hasOwnColor = node.style.color !== undefined || node.headerStyle.color !== undefined;
  return hasOwnColor ? undefined : contrastingColor(primary);
}

function validSpan(value: number | undefined): number {
  return value !== undefined && Number.isInteger(value) && value >= 1 ? value : 1;
}

function equalWidths(node: TableNode): ColumnWidth[] {
  const first = node.header[0] ?? node.rows[0] ?? node.footer[0];
  if (first === undefined) throw new Error("La tabla necesita widths() o al menos una fila para saber cuántas columnas tiene.");
  const count = first.reduce((total, cell) => total + (typeof cell === "string" ? 1 : validSpan(cell.colSpan)), 0);
  if (count > MAX_DEDUCED_COLUMNS) throw new RangeError(`La tabla no puede deducir más de ${MAX_DEDUCED_COLUMNS} columnas: usa widths().`);
  return Array.from({ length: count }, () => "*");
}

function columnOffsets(widths: readonly number[]): number[] {
  const offsets = [0];
  for (const width of widths) offsets.push((offsets.at(-1) ?? 0) + width);
  return offsets;
}

class RowGrouper {
  private readonly offsets: readonly number[];
  private readonly rowsLeft: number[];
  private readonly groups: TableRow[] = [];
  private cells: TableCell[] = [];
  private groupStart = 0;

  constructor(private readonly context: TableContext, private readonly set: RowSet) {
    this.offsets = columnOffsets(context.widths);
    this.rowsLeft = context.widths.map(() => 0);
  }

  measure(): TableRow[] {
    this.set.rows.forEach((values, index) => this.measureRow(values, index));
    return this.groups;
  }

  private offset(column: number): number {
    return this.offsets[column] ?? 0;
  }

  private measureRow(values: readonly StoredCell[], index: number): void {
    const { widths } = this.context;
    const path = this.set.path(index, index);
    const simple = !this.rowsLeft.some(Boolean) && values.every(value => typeof value === "string" || (value.colSpan ?? 1) === 1);
    const countError = `Se esperaban ${widths.length} celdas y se recibieron ${values.length}.`;
    const position: RowPosition = {
      index, path, simple,
      rowFill: this.set.stripe !== undefined && index % 2 === 1 ? this.set.stripe : undefined,
    };
    let column = 0;
    values.forEach((value, cellIndex) => {
      const cell: Cell = typeof value === "string" ? { text: value } : value;
      column = this.measureCell(cell, column, cellIndex, position, countError);
    });
    const covered = this.rowsLeft.filter(Boolean).length;
    if (covered !== widths.length) {
      throw new LayoutError(path, simple ? countError : `Las celdas cubren ${covered} de ${widths.length} columnas.`);
    }
    this.rowsLeft.forEach((remaining, k) => { this.rowsLeft[k] = remaining - 1; });
    if (this.rowsLeft.some(Boolean)) return;
    this.groups.push(tableGroup(this.cells, index - this.groupStart + 1, this.set.path(this.groupStart, index),
      this.set.fill, this.context.border, this.context.borderWidth));
    this.groupStart = index + 1;
    this.cells = [];
  }

  private measureCell(cell: Cell, startColumn: number, cellIndex: number, position: RowPosition, countError: string): number {
    const { node, widths } = this.context;
    const { index, path, simple, rowFill } = position;
    const cellPath = `${path}.cell[${cellIndex + 1}]`;
    const colSpan = span(cell.colSpan, "colSpan", cellPath);
    const rowSpan = span(cell.rowSpan, "rowSpan", cellPath);
    let column = startColumn;
    while (column < widths.length && (this.rowsLeft[column] ?? 0) > 0) column++;
    if (column + colSpan > widths.length) {
      throw simple ? new LayoutError(path, countError) : new LayoutError(cellPath,
        `La celda no cabe: empieza en la columna ${column + 1}, ocupa ${colSpan} y la tabla tiene ${widths.length}.`);
    }
    const blocked = this.rowsLeft.slice(column, column + colSpan).findIndex(Boolean);
    if (blocked >= 0) throw new LayoutError(cellPath, `La celda se superpone con la combinada que cubre la columna ${column + blocked + 1}.`);
    if (index + rowSpan > this.set.rows.length) {
      throw new LayoutError(cellPath, `rowSpan ${rowSpan} supera las filas disponibles (${this.set.rows.length - index}).`);
    }
    const width = this.offset(column + colSpan) - this.offset(column);
    const align = node.columnAlign[column];
    const textOnFill = cell.fill === undefined ? this.set.textOnFill : undefined;
    const cellStyle: TextStyle = {
      ...this.set.style,
      ...(textOnFill === undefined ? {} : { color: textOnFill }),
      ...(align === undefined ? {} : { align }),
      ...cell.style,
    };
    const textNode = paragraphNode(toSpans(cell.text), { padding: node.padding });
    const { item, fill } = withPath(cellPath, () => ({
      item: measureParagraph(textNode, width, cellStyle, cellPath),
      fill: cell.fill === undefined ? rowFill : resolveColor(cell.fill),
    }));
    this.cells.push({ x: this.offset(column), width, item, row: index - this.groupStart, rowSpan, fill });
    for (let k = column; k < column + colSpan; k++) this.rowsLeft[k] = rowSpan;
    return column + colSpan;
  }
}

function withPath<T>(path: string, measure: () => T): T {
  try {
    return measure();
  } catch (error) {
    if (error instanceof LayoutError) throw error;
    throw new LayoutError(path, error instanceof Error ? error.message : String(error));
  }
}

function rowRange(first: number, last: number): string {
  return first === last ? `${first + 1}` : `${first + 1}-${last + 1}`;
}

function span(value: number | undefined, label: string, path: string): number {
  if (value === undefined) return 1;
  if (!Number.isInteger(value) || value < 1) throw new LayoutError(path, `${label} debe ser un entero mayor o igual que 1.`);
  return value;
}

function distributeSpannedHeights(cells: readonly TableCell[], heights: number[]): void {
  for (const cell of cells.filter(cell => cell.rowSpan > 1).sort((a, b) => a.rowSpan - b.rowSpan)) {
    const spanned = heights.slice(cell.row, cell.row + cell.rowSpan).reduce((sum, height) => sum + height, 0);
    const missing = naturalHeight(cell) - spanned;
    if (missing > 0) for (let k = cell.row; k < cell.row + cell.rowSpan; k++) heights[k] = (heights[k] ?? 0) + missing / cell.rowSpan;
  }
}

function naturalHeight(cell: TableCell): number {
  return fragmentHeight(cell.item, cell.item.layout.lines.length);
}

function tableGroup(cells: readonly TableCell[], count: number, path: string,
  fill: RGBColor | undefined, border: RGBColor, borderWidth: number): TableRow {
  const heights = Array.from({ length: count }, () => 0);
  for (const cell of cells) {
    if (cell.rowSpan === 1) heights[cell.row] = Math.max(heights[cell.row] ?? 0, naturalHeight(cell));
  }
  distributeSpannedHeights(cells, heights);
  return { path, cells, heights, fill, border, borderWidth };
}
