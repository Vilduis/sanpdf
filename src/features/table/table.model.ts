import type { ColumnWidth } from "../../composition/engine/columns.js";
import { resolveColor, rgb } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { formatNumber } from "../../shared/numbers.js";
import type { Spacing } from "../../shared/spacing.js";
import type { TextAlignment } from "../text/layout/text-layout.js";
import { DEFAULT_BORDER_WIDTH } from "../text/text.model.js";
import { toSpans } from "../text/text.model.js";
import type { TextContent } from "../text/text.model.js";
import { validateTextStyle } from "../text/text-style.js";
import type { TextStyle } from "../text/text-style.js";

export interface Cell {
  readonly text: TextContent;
  readonly style?: TextStyle;
  /** Fondo de la celda; tiene prioridad sobre el de la fila, la cabecera o las filas alternadas. */
  readonly fill?: Color;
  readonly colSpan?: number;
  /** Las filas siguientes omiten las posiciones que cubre. */
  readonly rowSpan?: number;
}
/** Una celda: texto, número (se escribe sin ruido decimal ni notación científica) o una Cell con estilo, fondo o combinación. */
export type CellValue = string | number | Cell;
/** @internal Celda ya normalizada: los números pasan a texto al añadirlos. */
export type StoredCell = string | Cell;

/** Colores predeterminados de las tablas. */
export const TABLE_COLORS: {
  readonly border: Color;
  readonly header: Color;
  readonly stripe: Color;
} = Object.freeze({
  border: rgb(0.75, 0.78, 0.82),
  header: rgb(0.94, 0.96, 0.98),
  stripe: rgb(0.97, 0.97, 0.97),
});

/** @internal */
export interface TableNode {
  readonly kind: "table";
  widths: ColumnWidth[];
  /** Alineación por columna; el estilo de cada celda tiene prioridad. */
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
  headerFill: Color;
  footerFill: Color;
  /** Fondo de las filas pares del cuerpo (2.ª, 4.ª…); undefined las deja sin fondo. */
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
    padding: 8, border: TABLE_COLORS.border, borderWidth: DEFAULT_BORDER_WIDTH,
    headerFill: TABLE_COLORS.header, footerFill: TABLE_COLORS.header, stripe: undefined,
  };
}
