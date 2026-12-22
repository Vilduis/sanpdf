import { encodeWinAnsi } from "./win-ansi.js";
import { validateFont } from "./standard-fonts.js";
import type { StandardFont } from "./standard-fonts.js";
import { fontMetrics } from "./font-metrics.js";
import { DEFAULT_FONT, DEFAULT_FONT_SIZE } from "../../../shared/defaults.js";
import { positive, pdfNumber } from "../../../shared/numbers.js";

const UNITS_PER_EM = 1000;
const FIRST_ENCODED_BYTE = 32;

export interface FontOptions {
  readonly font?: StandardFont;
  readonly size?: number;
}

interface TextMeasurement {
  readonly width: number;
  readonly ascent: number;
  readonly descent: number;
  readonly leftOverhang: number;
  readonly rightOverhang: number;
}

export function unitsToPoints(units: number, size: number): number {
  return units * size / UNITS_PER_EM;
}

export function glyphUnits(font: StandardFont, byte: number): number {
  const units = fontMetrics[font].widths[byte - FIRST_ENCODED_BYTE];
  if (!units) throw new Error(`Falta la métrica de ${font} para el byte ${byte}.`);
  return units;
}

export function resolveFont(options: FontOptions): { font: StandardFont; size: number } {
  const font = options.font ?? DEFAULT_FONT;
  validateFont(font);
  const size = Number(pdfNumber(positive(options.size ?? DEFAULT_FONT_SIZE, "El tamaño de fuente")));
  positive(size, "El tamaño de fuente representable");
  return { font, size };
}

export function measureText(text: string, options: FontOptions = {}): TextMeasurement {
  const { font, size } = resolveFont(options);
  let units = 0;
  for (const byte of encodeWinAnsi(text)) units += glyphUnits(font, byte);
  const [ascent, descent, left, right] = fontMetrics[font].extents.map(extent => unitsToPoints(extent, size));
  if (ascent === undefined || descent === undefined || left === undefined || right === undefined) {
    throw new Error(`Faltan las métricas verticales de ${font}.`);
  }
  return { width: unitsToPoints(units, size), ascent, descent, leftOverhang: left, rightOverhang: right };
}
