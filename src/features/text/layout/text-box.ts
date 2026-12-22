import type { Color } from "../../../shared/color.js";
import { coordinates, finite, fitsWithin, positive } from "../../../shared/numbers.js";
import { layoutText } from "./text-layout.js";
import type { TextLayout, TextLayoutOptions } from "./text-layout.js";

export interface TextBoxOptions extends TextLayoutOptions {
  readonly x: number;
  readonly y: number;
  readonly height?: number;
  readonly color?: Color;
}

type TextBoxLayout = Pick<TextLayout, "lines" | "font" | "size" | "height">;

export function layoutTextBox(text: string, options: TextBoxOptions): TextBoxLayout {
  const { x, y } = coordinates(options.x, options.y);
  positive(options.width, "El ancho de la caja");
  const layout = layoutText(text, options);
  const height = options.height === undefined ? layout.height : positive(options.height, "La altura de la caja");
  if (!fitsWithin(layout.height, height)) {
    throw new RangeError(`El texto necesita ${layout.height.toFixed(2)} pt de alto; la caja tiene ${height.toFixed(2)} pt.`);
  }
  finite(y + height, "El borde inferior de la caja");
  finite(x + options.width, "El borde derecho de la caja");
  return { font: layout.font, size: layout.size, height,
    lines: layout.lines.map((line) => ({ ...line, x: x + line.x, baseline: y + line.baseline })) };
}
