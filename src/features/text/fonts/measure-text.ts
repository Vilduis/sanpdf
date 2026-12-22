import { encodeWinAnsi } from "./win-ansi.js";
import { StandardFonts, validateFont } from "./standard-fonts.js";
import type { StandardFont } from "./standard-fonts.js";
import { fontMetrics } from "./font-metrics.js";
import { positive, pdfNumber } from "../../../shared/numbers.js";
import { DEFAULT_FONT_SIZE } from "../text-style.js";

export interface FontOptions {
  readonly font?: StandardFont;
  readonly size?: number;
}

interface TextMeasurement {
  /** Avance de una línea, sin kerning, igual al usado por el operador Tj. */
  readonly width: number;
  /** Límites conservadores de la fuente, incluyendo acentos y descendentes. */
  readonly ascent: number;
  readonly descent: number;
  readonly leftOverhang: number;
  readonly rightOverhang: number;
}

/** Tamaño tal como se escribe en el PDF (precisión de seis decimales). @internal */
export function resolveFont(options: FontOptions): { font: StandardFont; size: number } {
  const font = options.font ?? StandardFonts.Helvetica;
  validateFont(font);
  const size = Number(pdfNumber(positive(options.size ?? DEFAULT_FONT_SIZE, "El tamaño de fuente")));
  positive(size, "El tamaño de fuente representable");
  return { font, size };
}

/** Mide una sola línea; admite los mismos caracteres que drawText. */
export function measureText(text: string, options: FontOptions = {}): TextMeasurement {
  const { font, size } = resolveFont(options);
  const data = fontMetrics[font];
  const bytes = encodeWinAnsi(text);
  let units = 0;
  for (const byte of bytes) {
    const width = data.widths[byte - 32];
    if (!width) throw new Error(`Falta la métrica de ${font} para el byte ${byte}.`);
    units += width;
  }
  // Mismo orden de operaciones que el resto del motor para que las medidas sean idénticas.
  const toPoints = (value: number): number => value * size / 1000;
  const [ascent, descent, left, right] = data.extents.map(toPoints);
  if (ascent === undefined || descent === undefined || left === undefined || right === undefined) {
    throw new Error(`Faltan las métricas verticales de ${font}.`);
  }
  return { width: units * size / 1000, ascent, descent,
    leftOverhang: left, rightOverhang: right };
}
