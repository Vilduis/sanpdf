import { resolveColor } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { resolveBorder } from "../../shared/border.js";
import { positive } from "../../shared/numbers.js";
import { resolveInsets } from "../../shared/spacing.js";
import type { Spacing } from "../../shared/spacing.js";
import { requireString } from "../../shared/validate.js";
import { normalizeURL } from "../../core/url.js";
import { validateFont } from "./fonts/standard-fonts.js";
import type { StandardFont } from "./fonts/standard-fonts.js";
import type { TextNode } from "./text.model.js";
import { validateTextStyle } from "./text-style.js";
import type { TextStyle } from "./text-style.js";

/** Ajusta el estilo y la caja de un texto. Todos los métodos devuelven el mismo objeto para encadenarlos. */
export class TextBuilder {
  constructor(private readonly node: TextNode) {}

  private apply(style: TextStyle): this {
    this.node.style = { ...this.node.style, ...validateTextStyle(style) };
    return this;
  }

  /** Tamaño de fuente en puntos. */
  fontSize(value: number): this { return this.apply({ fontSize: positive(value, "El tamaño de fuente") }); }

  /** Distancia entre las líneas base, en puntos. */
  lineHeight(value: number): this { return this.apply({ lineHeight: positive(value, "El interlineado") }); }

  /** Fuente estándar, por ejemplo `"Times-Roman"` o `"Courier"`. */
  font(value: StandardFont): this { return this.apply({ font: validateFont(value) }); }

  /** Texto en negrita. */
  bold(): this { return this.apply({ bold: true }); }

  /** Texto en cursiva. */
  italic(): this { return this.apply({ italic: true }); }

  /** Color del texto: `"#1F4788"` o `rgb(...)`. */
  color(value: Color): this { return this.apply({ color: resolveColor(value) }); }

  /** Alinea el texto a la izquierda. */
  alignLeft(): this { return this.apply({ align: "left" }); }

  /** Centra el texto. */
  alignCenter(): this { return this.apply({ align: "center" }); }

  /** Alinea el texto a la derecha. */
  alignRight(): this { return this.apply({ align: "right" }); }

  /** Espacio interior del bloque: un número para los cuatro lados o `{ top, right, bottom, left }`. */
  padding(value: Spacing): this {
    this.node.box = { ...this.node.box, padding: resolveInsets(value) };
    return this;
  }

  /** Color de fondo del bloque. */
  fill(value: Color): this {
    this.node.box = { ...this.node.box, fill: resolveColor(value) };
    return this;
  }

  /** Borde del bloque; `width` en puntos (0.5 por defecto). */
  border(value: Color, width?: number): this {
    this.node.box = { ...this.node.box, ...resolveBorder(value, width) };
    return this;
  }

  /** Evita que el bloque se divida entre dos páginas. */
  keepTogether(): this {
    this.node.keepTogether = true;
    return this;
  }

  /** Todo el bloque abre esta dirección (`http:`, `https:`, `mailto:` o `tel:`) al hacer clic. */
  link(url: string): this {
    this.node.link = normalizeURL(url);
    return this;
  }

  /** Añade el texto, o el título indicado, al panel de marcadores del PDF. */
  bookmark(title?: string): this {
    this.node.bookmark = title === undefined
      ? this.node.spans.map(span => span.text).join("")
      : requireString(title, "El título del marcador");
    return this;
  }
}
