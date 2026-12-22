import { resolveColor } from "./color.js";
import type { Color, RGBColor } from "./color.js";
import { positive } from "./numbers.js";

export function resolveBorder(color: Color, width?: number): { border: RGBColor; borderWidth?: number } {
  return {
    border: resolveColor(color),
    ...(width === undefined ? {} : { borderWidth: positive(width, "El grosor del borde") }),
  };
}
