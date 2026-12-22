import type { ColumnWidth } from "../../composition/engine/columns.js";
import { resolveColor } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { positive } from "../../shared/numbers.js";
import { resolveInsets } from "../../shared/spacing.js";
import type { Spacing } from "../../shared/spacing.js";
import { validateAlignment } from "../text/layout/alignment.js";
import type { TextAlignment } from "../text/layout/text-layout.js";
import { validateTextStyle } from "../text/text-style.js";
import type { TextStyle } from "../text/text-style.js";
import { TABLE_COLORS, toStoredCell } from "./table.model.js";
import type { CellValue, TableNode } from "./table.model.js";

export class TableBuilder {
  /** @internal */
  constructor(private readonly node: TableNode) {}

  /** Ancho de cada columna: números en puntos, "*" para repartir el resto o { weight }. Sin widths(), las columnas se reparten por igual. */
  widths(...widths: ColumnWidth[]): this { this.node.widths = widths; return this; }
  /**
   * Alineación de cada columna en cabecera, cuerpo y totales: alignColumns("left", "center", "right").
   * Usa undefined para conservar la alineación heredada. El estilo de una celda tiene prioridad.
   */
  alignColumns(...aligns: (TextAlignment | undefined)[]): this {
    this.node.columnAlign = aligns.map(align => align === undefined ? undefined : validateAlignment(align));
    return this;
  }
  /** Añade otra fila de cabecera, además de la de table(...cabeceras). */
  headerRow(...cells: CellValue[]): this { this.node.header.push(cells.map(toStoredCell)); return this; }
  /** Fila del cuerpo: texto, números o Cell. */
  row(...cells: CellValue[]): this { this.node.rows.push(cells.map(toStoredCell)); return this; }
  /** Fila final de totales: va después del cuerpo, en negrita y con fondo. No se separa del final del cuerpo entre páginas. */
  footerRow(...cells: CellValue[]): this { this.node.footer.push(cells.map(toStoredCell)); return this; }
  style(value: TextStyle): this { this.node.style = { ...this.node.style, ...validateTextStyle(value) }; return this; }
  headerStyle(value: TextStyle): this { this.node.headerStyle = { ...this.node.headerStyle, ...validateTextStyle(value) }; return this; }
  footerStyle(value: TextStyle): this { this.node.footerStyle = { ...this.node.footerStyle, ...validateTextStyle(value) }; return this; }
  padding(value: Spacing): this { this.node.padding = resolveInsets(value); return this; }
  /** Color de las líneas; width en puntos (0.5 por defecto). */
  border(value: Color, width?: number): this {
    this.node.border = resolveColor(value);
    if (width !== undefined) this.node.borderWidth = positive(width, "El grosor del borde");
    return this;
  }
  headerFill(value: Color): this { this.node.headerFill = resolveColor(value); return this; }
  footerFill(value: Color): this { this.node.footerFill = resolveColor(value); return this; }
  /** Alterna el fondo de las filas del cuerpo para facilitar la lectura. */
  stripedRows(value: Color = TABLE_COLORS.stripe): this { this.node.stripe = resolveColor(value); return this; }
}
