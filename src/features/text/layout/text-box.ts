import type { Color } from "../../../shared/color.js";
import { layoutText } from "./text-layout.js";
import type { TextLayout, TextLayoutOptions } from "./text-layout.js";
import { finite, positive } from "../../../shared/numbers.js";

export interface TextBoxOptions extends TextLayoutOptions {
  readonly x: number;
  /** Borde superior de la caja. */
  readonly y: number;
  /** Si se omite, la altura se calcula. Si no cabe, se lanza un error antes de dibujar. */
  readonly height?: number;
  readonly color?: Color;
}

export type TextBoxLayout = Pick<TextLayout, "lines" | "font" | "size" | "height">;

/** Líneas en coordenadas absolutas; height es la altura de la caja. */
export function layoutTextBox(text: string, options: TextBoxOptions): TextBoxLayout {
  const x = finite(options.x, "x");
  const y = finite(options.y, "y");
  positive(options.width, "El ancho de la caja");
  const layout = layoutText(text, options);
  const height = options.height === undefined ? layout.height : positive(options.height, "La altura de la caja");
  if (height + 1e-8 < layout.height) throw new RangeError(`El texto necesita ${layout.height.toFixed(2)} pt de alto; la caja tiene ${height.toFixed(2)} pt.`);
  finite(y + height, "El borde inferior de la caja");
  finite(x + options.width, "El borde derecho de la caja");
  return { font: layout.font, size: layout.size, height,
    lines: layout.lines.map((line) => ({ ...line, x: x + line.x, baseline: y + line.baseline })) };
}
