import { appendAll } from "../../shared/append-all.js";
import { assertNever } from "../../shared/assert.js";
import { TOLERANCE, fitsWithin } from "../../shared/numbers.js";
import { LayoutError } from "./types.js";
import type { Block, BoxPaint, Command, FlowItem, TableCell, TableRow, TextItem } from "./types.js";

export function rectangle(x: number, y: number, width: number, height: number, paint: BoxPaint): Command {
  return { kind: "rectangle", x, y, width, height, fill: paint.fill, border: paint.border, borderWidth: paint.borderWidth };
}

function cellBox(row: TableRow, cell: TableCell, y: number, height: number): Command {
  return rectangle(cell.x, y, cell.width, height, { fill: cell.fill ?? row.fill, border: row.border, borderWidth: row.borderWidth });
}

export function translate(commands: readonly Command[], x: number, y: number): Command[] {
  return commands.map(command => ({ ...command, x: command.x + x, y: command.y + y }));
}

export function fragmentHeight(item: TextItem, count: number): number {
  const { layout, padding } = item;
  return padding.top + padding.bottom + (count ? layout.ascent + layout.descent + (count - 1) * layout.lineHeight : 0);
}

export function linesThatFit(item: TextItem, height: number): number {
  const firstLineHeight = fragmentHeight(item, 1);
  if (!fitsWithin(firstLineHeight, height)) return 0;
  return Math.floor((height - firstLineHeight + TOLERANCE) / item.layout.lineHeight) + 1;
}

export function textFragment(item: TextItem, start: number = 0, count: number = item.layout.lines.length): Block {
  const { layout, padding, width } = item;
  const height = fragmentHeight(item, count);
  const commands: Command[] = [];
  if (height > 0 && (item.fill || item.border)) commands.push(rectangle(0, 0, width, height, item));
  if (start === 0 && item.bookmark !== undefined) commands.push({ kind: "bookmark", x: 0, y: 0, title: item.bookmark });
  if (start === 0 && count > 0) appendAll(commands, item.lead);
  for (const line of layout.lines.slice(start, start + count)) {
    const baseline = padding.top + line.baseline - start * layout.lineHeight;
    for (const segment of line.segments) {
      commands.push({
        kind: "text", x: padding.left + segment.x, y: baseline,
        text: segment.text, font: segment.font, size: layout.size, color: segment.color,
      });
      if (segment.link !== undefined) commands.push({
        kind: "link", x: padding.left + segment.x, y: baseline - layout.ascent,
        width: segment.width, height: layout.ascent + layout.descent, url: segment.link,
      });
    }
  }
  return { height, commands };
}

export function rowFragment(row: TableRow, starts: readonly number[], counts: readonly number[]): Block {
  const height = Math.max(0, ...row.cells.map((cell, index) => fragmentHeight(cell.item, counts[index] ?? 0)));
  const commands: Command[] = [];
  row.cells.forEach((cell, index) => {
    if (height > 0) commands.push(cellBox(row, cell, 0, height));
    appendAll(commands, translate(textFragment(cell.item, starts[index] ?? 0, counts[index] ?? 0).commands, cell.x, 0));
  });
  return { height, commands };
}

export function fullRow(row: TableRow): Block {
  const tops = [0];
  for (const height of row.heights) tops.push((tops.at(-1) ?? 0) + height);
  const top = (row: number): number => tops[row] ?? 0;
  const commands: Command[] = [];
  for (const cell of row.cells) {
    const y = top(cell.row);
    const height = top(cell.row + cell.rowSpan) - y;
    if (height > 0) commands.push(cellBox(row, cell, y, height));
    appendAll(commands, translate(textFragment(cell.item).commands, cell.x, y));
  }
  return { height: tops.at(-1) ?? 0, commands };
}

export function stack(items: readonly FlowItem[]): Block {
  let height = 0;
  const commands: Command[] = [];
  const append = (block: Block) => {
    appendAll(commands, translate(block.commands, 0, height));
    height += block.height;
  };
  for (const item of items) {
    switch (item.kind) {
      case "table":
        append(item.header);
        item.rows.forEach(row => append(fullRow(row)));
        break;
      case "text": append(textFragment(item)); break;
      case "atomic": append(item); break;
      case "break":
        throw new LayoutError(item.path, "pageBreak() solo se admite en el contenido principal, fuera de filas, encabezados y pies.");
      case "overlay":
        throw new Error("Error interno: un elemento colocado con at() llegó a un contenedor.");
      default: assertNever(item, "Elemento de flujo desconocido");
    }
  }
  return { height, commands };
}
