import type { ColumnWidth } from "../../composition/engine/columns.js";
import { LINE_GRAY, resolveColor, rgb } from "../../shared/color.js";
import type { Color, RGBColor } from "../../shared/color.js";
import { DEFAULT_BORDER_WIDTH, DEFAULT_TABLE_PADDING } from "../../shared/defaults.js";
import { formatNumber } from "../../shared/numbers.js";
import type { Spacing } from "../../shared/spacing.js";
import type { TextAlignment } from "../text/layout/text-layout.js";
import { toSpans } from "../text/text.model.js";
import type { TextContent } from "../text/text.model.js";
import { validateTextStyle } from "../text/text-style.js";
import type { TextStyle } from "../text/text-style.js";

/** Una celda con estilo, fondo o combinación de columnas y filas. */
export interface Cell {
  /** Contenido de la celda: texto simple o fragmentos con estilos. */
  readonly text: TextContent;
  /** Estilo de la celda; tiene prioridad sobre el de la columna y el de la fila. */
  readonly style?: TextStyle;
  /** Fondo de la celda; tiene prioridad sobre el de la fila, la cabecera o las filas alternadas. */
  readonly fill?: Color;
  /** Cantidad de columnas que ocupa (1 por defecto). */
  readonly colSpan?: number;
  /** Cantidad de filas que ocupa (1 por defecto); las filas siguientes omiten esas posiciones. */
  readonly rowSpan?: number;
}

/** Contenido de una celda: texto, número (sin ruido decimal ni notación científica) o una `Cell`. */
export type CellValue = string | number | Cell;

export type StoredCell = string | Cell;

export const DEFAULT_HEADER_FILL: RGBColor = rgb(0.94, 0.96, 0.98);

export const DEFAULT_STRIPE_FILL: RGBColor = rgb(0.97, 0.97, 0.97);

export interface TableNode {
  readonly kind: "table";
  widths: ColumnWidth[];
  columnAlign: (TextAlignment | undefined)[];
  header: StoredCell[][];
  rows: StoredCell[][];
  footer: StoredCell[][];
  style: TextStyle;
  headerStyle: TextStyle;
  footerStyle: TextStyle;
  padding: Spacing;
  border: Color;
  borderWidth: number;
  headerFill: Color | undefined;
  footerFill: Color;
  stripe: Color | undefined;
}

export function toStoredCell(value: CellValue): StoredCell {
  if (typeof value === "number") return formatNumber(value, "Una celda numérica");
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null) return copyCell(value);
  throw new TypeError("Una celda debe ser texto, un número o un objeto Cell.");
}

function copyCell(cell: Cell): Cell {
  return {
    text: toSpans(cell.text),
    ...(cell.style === undefined ? {} : { style: validateTextStyle(cell.style) }),
    ...(cell.fill === undefined ? {} : { fill: resolveColor(cell.fill) }),
    ...(cell.colSpan === undefined ? {} : { colSpan: cell.colSpan }),
    ...(cell.rowSpan === undefined ? {} : { rowSpan: cell.rowSpan }),
  };
}

export function createTableNode(): TableNode {
  return {
    kind: "table", widths: [], columnAlign: [], header: [], rows: [], footer: [],
    style: {}, headerStyle: { bold: true }, footerStyle: { bold: true },
    padding: DEFAULT_TABLE_PADDING, border: LINE_GRAY, borderWidth: DEFAULT_BORDER_WIDTH,
    headerFill: undefined, footerFill: DEFAULT_HEADER_FILL, stripe: undefined,
  };
}
