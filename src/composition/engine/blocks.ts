import { assertNever } from "../../shared/assert.js";
import { LayoutError } from "./types.js";
import type { Block, Command, FlowItem, TableCell, TableRow, TextItem } from "./types.js";

/** Fondo y borde de una celda; el fondo propio de la celda tiene prioridad sobre el de la fila. */
function cellBox(row: TableRow, cell: TableCell, y: number, height: number): Command {
  return { kind: "rectangle", x: cell.x, y, width: cell.width, height,
    fill: cell.fill ?? row.fill, border: row.border, borderWidth: row.borderWidth };
}

export function translate(commands: readonly Command[], x: number, y: number): Command[] {
  return commands.map(command => ({ ...command, x: command.x + x, y: command.y + y }));
}

/** Altura de un fragmento de texto con count líneas, incluido el padding. */
export function fragmentHeight(item: TextItem, count: number): number {
  const { layout, padding } = item;
  return padding.top + padding.bottom + (count ? layout.ascent + layout.descent + (count - 1) * layout.lineHeight : 0);
}

/** Líneas que caben en una altura dada (0 si ni una línea cabe). */
export function linesThatFit(item: TextItem, height: number): number {
  const room = height - fragmentHeight(item, 1);
  return room < -1e-8 ? 0 : Math.floor((room + 1e-8) / item.layout.lineHeight) + 1;
}

export function textFragment(item: TextItem, start: number = 0, count: number = item.layout.lines.length): Block {
  const { layout, padding, width } = item;
  const height = fragmentHeight(item, count);
  const commands: Command[] = [];
  if (height > 0 && (item.fill || item.border)) {
    commands.push({ kind: "rectangle", x: 0, y: 0, width, height, fill: item.fill, border: item.border, borderWidth: item.borderWidth });
  }
  if (start === 0 && item.bookmark !== undefined) commands.push({ kind: "bookmark", x: 0, y: 0, title: item.bookmark });
  if (start === 0 && count > 0) commands.push(...item.lead);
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

/** Parte de una fila de tabla: starts/counts indican qué líneas de cada celda se dibujan. */
export function rowFragment(row: TableRow, starts: readonly number[], counts: readonly number[]): Block {
  const height = Math.max(0, ...row.cells.map((cell, index) => fragmentHeight(cell.item, counts[index] ?? 0)));
  const commands: Command[] = [];
  row.cells.forEach((cell, index) => {
    if (height > 0) commands.push(cellBox(row, cell, 0, height));
    commands.push(...translate(textFragment(cell.item, starts[index] ?? 0, counts[index] ?? 0).commands, cell.x, 0));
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
    commands.push(...translate(textFragment(cell.item).commands, cell.x, y));
  }
  return { height: tops.at(-1) ?? 0, commands };
}

/** Mide un contenedor indivisible; nunca pagina dentro de una fila o cabecera. */
export function stack(items: readonly FlowItem[]): Block {
  let height = 0;
  const commands: Command[] = [];
  const append = (block: Block) => {
    commands.push(...translate(block.commands, 0, height));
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
        // at() solo existe en PDF y añade a la raíz del contenido: nunca llega a una fila, encabezado o pie.
        throw new Error("Error interno: un elemento colocado con at() llegó a un contenedor.");
      default: assertNever(item, "Elemento de flujo desconocido");
    }
  }
  return { height, commands };
}
