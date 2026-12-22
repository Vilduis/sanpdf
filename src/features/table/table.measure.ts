import { fragmentHeight, fullRow, stack } from "../../composition/engine/blocks.js";
import { columnWidths } from "../../composition/engine/columns.js";
import type { ColumnWidth } from "../../composition/engine/columns.js";
import { LayoutError } from "../../composition/engine/types.js";
import type { FlowItem, TableCell, TableRow } from "../../composition/engine/types.js";
import { resolveColor } from "../../shared/color.js";
import type { RGBColor } from "../../shared/color.js";
import { positive } from "../../shared/numbers.js";
import { createTextNode, toSpans } from "../text/text.model.js";
import { measureParagraph } from "../text/text.measure.js";
import type { TextStyle } from "../text/text-style.js";
import type { Cell, StoredCell, TableNode } from "./table.model.js";

/** Parte de la tabla que se mide: cabecera, cuerpo o totales. */
interface RowSet {
  readonly rows: readonly (readonly StoredCell[])[];
  readonly style: TextStyle;
  /** Fondo de todas las filas del conjunto. */
  readonly fill: RGBColor | undefined;
  /** Fondo de las filas pares, si se alternan. */
  readonly stripe: RGBColor | undefined;
  readonly path: (first: number, last: number) => string;
}

interface TableContext {
  readonly node: TableNode;
  readonly widths: readonly number[];
  readonly border: RGBColor;
  readonly borderWidth: number;
}

export function measureTable(node: TableNode, available: number, style: TextStyle, path: string): FlowItem[] {
  const context: TableContext = {
    node, widths: columnWidths(node.widths.length ? node.widths : equalWidths(node), available),
    border: resolveColor(node.border), borderWidth: positive(node.borderWidth, "El grosor del borde de la tabla"),
  };
  if (node.columnAlign.length > context.widths.length) {
    throw new Error(`alignColumns() recibió ${node.columnAlign.length} alineaciones para ${context.widths.length} columnas.`);
  }
  const header = stack(measureRows(context, {
    rows: node.header, style: { ...style, ...node.headerStyle }, fill: resolveColor(node.headerFill), stripe: undefined,
    path: (first, last) => node.header.length === 1 ? `${path}.header` : `${path}.header[${rowRange(first, last)}]`,
  }).map(group => ({ kind: "atomic" as const, path: group.path, ...fullRow(group) })));
  const body = measureRows(context, {
    rows: node.rows, style, fill: undefined, stripe: node.stripe === undefined ? undefined : resolveColor(node.stripe),
    path: (first, last) => `${path}.row[${rowRange(first, last)}]`,
  });
  const footer = measureRows(context, {
    rows: node.footer, style: { ...style, ...node.footerStyle }, fill: resolveColor(node.footerFill), stripe: undefined,
    path: (first, last) => `${path}.footer[${rowRange(first, last)}]`,
  });
  return [{ kind: "table", path, header, rows: [...body, ...footer], bodyCount: body.length }];
}

const MAX_DEDUCED_COLUMNS = 1000;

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

/** Agrupa filas unidas por rowSpan; cada grupo se pagina como una unidad. */
function measureRows({ node, widths, border, borderWidth }: TableContext, set: RowSet): TableRow[] {
  const lefts = [0];
  for (const width of widths) lefts.push((lefts.at(-1) ?? 0) + width);
  const left = (column: number): number => lefts[column] ?? 0;
  // Filas que aún ocupa cada columna, incluida la actual.
  const occupied = widths.map(() => 0);
  const groups: TableRow[] = [];
  let start = 0;
  let cells: TableCell[] = [];
  set.rows.forEach((values, index) => {
    const path = set.path(index, index);
    const simple = !occupied.some(Boolean) && values.every(value => typeof value === "string" || (value.colSpan ?? 1) === 1);
    const countError = `Se esperaban ${widths.length} celdas y se recibieron ${values.length}.`;
    const rowFill = set.stripe !== undefined && index % 2 === 1 ? set.stripe : undefined;
    let column = 0;
    values.forEach((value, cellIndex) => {
      const cell: Cell = typeof value === "string" ? { text: value } : value;
      const cellPath = `${path}.cell[${cellIndex + 1}]`;
      const colSpan = span(cell.colSpan, "colSpan", cellPath);
      const rowSpan = span(cell.rowSpan, "rowSpan", cellPath);
      while (column < widths.length && (occupied[column] ?? 0) > 0) column++;
      if (column + colSpan > widths.length) {
        throw simple ? new LayoutError(path, countError) : new LayoutError(cellPath,
          `La celda no cabe: empieza en la columna ${column + 1}, ocupa ${colSpan} y la tabla tiene ${widths.length}.`);
      }
      const blocked = occupied.slice(column, column + colSpan).findIndex(Boolean);
      if (blocked >= 0) throw new LayoutError(cellPath, `La celda se superpone con la combinada que cubre la columna ${column + blocked + 1}.`);
      if (index + rowSpan > set.rows.length) {
        throw new LayoutError(cellPath, `rowSpan ${rowSpan} supera las filas disponibles (${set.rows.length - index}).`);
      }
      const width = left(column + colSpan) - left(column);
      const align = node.columnAlign[column];
      const cellStyle: TextStyle = { ...set.style, ...(align === undefined ? {} : { align }), ...cell.style };
      const textNode = { ...createTextNode(toSpans(cell.text)), box: { padding: node.padding } };
      const { item, fill } = withPath(cellPath, () => ({
        item: measureParagraph(textNode, width, cellStyle, cellPath),
        fill: cell.fill === undefined ? rowFill : resolveColor(cell.fill),
      }));
      cells.push({ x: left(column), width, item, row: index - start, rowSpan, fill });
      for (let k = column; k < column + colSpan; k++) occupied[k] = rowSpan;
      column += colSpan;
    });
    const covered = occupied.filter(Boolean).length;
    if (covered !== widths.length) {
      throw new LayoutError(path, simple ? countError : `Las celdas cubren ${covered} de ${widths.length} columnas.`);
    }
    occupied.forEach((remaining, k) => { occupied[k] = remaining - 1; });
    if (occupied.some(Boolean)) return;
    groups.push(tableGroup(cells, index - start + 1, set.path(start, index), set.fill, border, borderWidth));
    start = index + 1;
    cells = [];
  });
  return groups;
}

/** Atribuye a la celda los errores de medición de su texto. */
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

function tableGroup(cells: readonly TableCell[], count: number, path: string,
  fill: RGBColor | undefined, border: RGBColor, borderWidth: number): TableRow {
  const heights = Array.from({ length: count }, () => 0);
  const naturalHeight = (cell: TableCell): number => fragmentHeight(cell.item, cell.item.layout.lines.length);
  for (const cell of cells) {
    if (cell.rowSpan === 1) heights[cell.row] = Math.max(heights[cell.row] ?? 0, naturalHeight(cell));
  }
  // Las celdas combinadas reparten la altura que les falte entre las filas que cubren.
  for (const cell of cells.filter(cell => cell.rowSpan > 1).sort((a, b) => a.rowSpan - b.rowSpan)) {
    const spanned = heights.slice(cell.row, cell.row + cell.rowSpan).reduce((sum, height) => sum + height, 0);
    const missing = naturalHeight(cell) - spanned;
    if (missing > 0) for (let k = cell.row; k < cell.row + cell.rowSpan; k++) heights[k] = (heights[k] ?? 0) + missing / cell.rowSpan;
  }
  return { path, cells, heights, fill, border, borderWidth };
}
