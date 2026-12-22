import { resolveColor } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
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

export class TextBuilder {
  /** @internal */
  constructor(private readonly node: TextNode) {}
  private apply(style: TextStyle): this { this.node.style = { ...this.node.style, ...validateTextStyle(style) }; return this; }
  fontSize(value: number): this { return this.apply({ fontSize: positive(value, "El tamaño de fuente") }); }
  lineHeight(value: number): this { return this.apply({ lineHeight: positive(value, "El interlineado") }); }
  font(value: StandardFont): this { return this.apply({ font: validateFont(value) }); }
  bold(): this { return this.apply({ bold: true }); }
  italic(): this { return this.apply({ italic: true }); }
  color(value: Color): this { return this.apply({ color: resolveColor(value) }); }
  alignLeft(): this { return this.apply({ align: "left" }); }
  alignCenter(): this { return this.apply({ align: "center" }); }
  alignRight(): this { return this.apply({ align: "right" }); }
  padding(value: Spacing): this { this.node.box = { ...this.node.box, padding: resolveInsets(value) }; return this; }
  /** Color de fondo del bloque. */
  fill(value: Color): this { this.node.box = { ...this.node.box, fill: resolveColor(value) }; return this; }
  /** Borde del bloque; width en puntos (0.5 por defecto). */
  border(value: Color, width?: number): this {
    this.node.box = {
      ...this.node.box, border: resolveColor(value),
      ...(width === undefined ? {} : { borderWidth: positive(width, "El grosor del borde") }),
    };
    return this;
  }
  keepTogether(): this { this.node.keepTogether = true; return this; }
  /** Todo el bloque abre esta dirección al hacer clic. Los fragmentos con su propio link la sustituyen. */
  link(url: string): this { this.node.link = normalizeURL(url); return this; }
  /** Añade el texto (o el título indicado) al panel de marcadores del PDF. */
  bookmark(title?: string): this {
    this.node.bookmark = title === undefined ? this.node.spans.map(span => span.text).join("") : requireString(title, "El título del marcador");
    return this;
  }
}
