import { BLACK } from "../../../shared/color.js";
import { resolveFont } from "../fonts/measure-text.js";
import type { FontOptions } from "../fonts/measure-text.js";
import type { StandardFont } from "../fonts/standard-fonts.js";
import { layoutRuns } from "./rich-text.js";

/** Alineación horizontal del texto dentro de su ancho. */
export type TextAlignment = "left" | "center" | "right";

export interface TextLayoutOptions extends FontOptions {
  readonly width: number;
  readonly lineHeight?: number;
  readonly align?: TextAlignment;
}

interface TextLayoutLine {
  readonly text: string;
  readonly x: number;
  readonly baseline: number;
}

export interface TextLayout {
  readonly lines: readonly TextLayoutLine[];
  readonly height: number;
  readonly font: StandardFont;
  readonly size: number;
}

export function layoutText(text: string, options: TextLayoutOptions): TextLayout {
  const { font, size } = resolveFont(options);
  const layout = layoutRuns([{ text, font, color: BLACK, link: undefined }], {
    width: options.width, size, font,
    ...(options.lineHeight === undefined ? {} : { lineHeight: options.lineHeight }),
    ...(options.align === undefined ? {} : { align: options.align }),
  });
  return {
    lines: layout.lines.map(line => ({
      text: line.segments.map(segment => segment.text).join(""),
      x: line.x, baseline: line.baseline,
    })),
    height: layout.height, font, size,
  };
}
