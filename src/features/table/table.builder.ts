import type { ColumnWidth } from "../../composition/engine/columns.js";
import { resolveColor } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { resolveBorder } from "../../shared/border.js";
import { resolveInsets } from "../../shared/spacing.js";
import type { Spacing } from "../../shared/spacing.js";
import { validateAlignment } from "../text/layout/alignment.js";
import type { TextAlignment } from "../text/layout/text-layout.js";
import { validateTextStyle } from "../text/text-style.js";
import type { TextStyle } from "../text/text-style.js";
import { DEFAULT_STRIPE_FILL, toStoredCell } from "./table.model.js";
import type { CellValue, TableNode } from "./table.model.js";

/** Define las columnas, las filas y el aspecto de una tabla. */
export class TableBuilder {
  constructor(private readonly node: TableNode) {}

  /**
   * Ancho de cada columna: un número en puntos, `"*"` para repartir el resto o `{ weight }` para una proporción.
   * Sin `widths()`, las columnas se reparten por igual.
   *
   * @example
   * doc.table("Producto", "Cant.", "Precio").widths("*", 60, 90);
   */
  widths(...widths: ColumnWidth[]): this {
    this.node.widths = widths;
    return this;
  }

  /**
   * Alineación de cada columna, por orden. Usa `undefined` para conservar la alineación heredada.
   *
   * @example
   * table.alignColumns("left", "center", "right");
   */
  alignColumns(...aligns: (TextAlignment | undefined)[]): this {
    this.node.columnAlign = aligns.map(align => align === undefined ? undefined : validateAlignment(align));
    return this;
  }

  /** Añade otra fila de cabecera, además de la de `table(...cabeceras)`. */
  headerRow(...cells: CellValue[]): this {
    this.node.header.push(cells.map(toStoredCell));
    return this;
  }

  /**
   * Añade una fila al cuerpo. Las celdas pueden ser texto, números o `Cell`.
   *
   * @example
   * table.row("Cable", 2, 40);
   */
  row(...cells: CellValue[]): this {
    this.node.rows.push(cells.map(toStoredCell));
    return this;
  }

  /** Añade una fila de totales después del cuerpo, en negrita y con fondo. Nunca queda sola en una página. */
  footerRow(...cells: CellValue[]): this {
    this.node.footer.push(cells.map(toStoredCell));
    return this;
  }

  /** Estilo del texto del cuerpo de la tabla. */
  style(value: TextStyle): this {
    this.node.style = { ...this.node.style, ...validateTextStyle(value) };
    return this;
  }

  /** Estilo del texto de la cabecera (negrita por defecto). */
  headerStyle(value: TextStyle): this {
    this.node.headerStyle = { ...this.node.headerStyle, ...validateTextStyle(value) };
    return this;
  }

  /** Estilo del texto de las filas de totales (negrita por defecto). */
  footerStyle(value: TextStyle): this {
    this.node.footerStyle = { ...this.node.footerStyle, ...validateTextStyle(value) };
    return this;
  }

  /** Espacio interior de cada celda: un número o `{ top, right, bottom, left }` (8 pt por defecto). */
  padding(value: Spacing): this {
    this.node.padding = resolveInsets(value);
    return this;
  }

  /** Color de las líneas; `width` en puntos (0.5 por defecto). */
  border(value: Color, width?: number): this {
    Object.assign(this.node, resolveBorder(value, width));
    return this;
  }

  /** Color de fondo de la cabecera. */
  headerFill(value: Color): this {
    this.node.headerFill = resolveColor(value);
    return this;
  }

  /** Color de fondo de las filas de totales. */
  footerFill(value: Color): this {
    this.node.footerFill = resolveColor(value);
    return this;
  }

  /** Alterna el fondo de las filas del cuerpo para facilitar la lectura. */
  stripedRows(value: Color = DEFAULT_STRIPE_FILL): this {
    this.node.stripe = resolveColor(value);
    return this;
  }
}
