import { finite, pdfNumber } from "./numbers.js";

/** Color por componentes rojo, verde y azul, cada uno entre 0 y 1. */
export interface RGBColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** Un color como cadena hexadecimal (`"#1F4788"` o `"#abc"`) o como valor de `rgb()`. */
export type Color = RGBColor | string;

/**
 * Crea un color a partir de sus componentes rojo, verde y azul, cada uno entre 0 y 1.
 *
 * @example
 * doc.text("Aviso").color(rgb(0.8, 0.1, 0.1));
 */
export function rgb(r: number, g: number, b: number): RGBColor {
  for (const [label, value] of [["r", r], ["g", g], ["b", b]] as const) {
    finite(value, label);
    if (value < 0 || value > 1) throw new RangeError(`${label} debe estar entre 0 y 1.`);
  }
  return Object.freeze({ r, g, b });
}

/**
 * Convierte un color hexadecimal (`"#RRGGBB"` o `"#RGB"`, con o sin `#`) en un color.
 *
 * @example
 * doc.text("Título").color(hex("#1F4788"));
 */
export function hex(value: string): RGBColor {
  if (typeof value !== "string") throw new TypeError('El color hexadecimal debe ser texto, por ejemplo "#1F4788".');
  const code = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim())?.[1];
  if (code === undefined) throw new RangeError(`Color hexadecimal inválido: "${value}". Usa "#RRGGBB" o "#RGB".`);
  const digits = code.length === 3 ? [...code].map(digit => digit + digit).join("") : code;
  const channel = (index: number) => parseInt(digits.slice(index, index + 2), 16) / 255;
  return rgb(channel(0), channel(2), channel(4));
}

export const BLACK: RGBColor = rgb(0, 0, 0);
const WHITE: RGBColor = rgb(1, 1, 1);
export const LINE_GRAY: RGBColor = rgb(0.75, 0.78, 0.82);

export function resolveColor(color: Color): RGBColor {
  if (typeof color === "string") return hex(color);
  if (typeof color !== "object" || color === null) {
    throw new TypeError('El color debe ser una cadena hexadecimal ("#1F4788") o un valor de rgb().');
  }
  return rgb(color.r, color.g, color.b);
}

function relativeLuminance({ r, g, b }: RGBColor): number {
  const linear = (channel: number) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrastRatio(a: RGBColor, b: RGBColor): number {
  const [first, second] = [relativeLuminance(a), relativeLuminance(b)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function contrastingColor(background: RGBColor): RGBColor {
  return contrastRatio(background, WHITE) > contrastRatio(background, BLACK) ? WHITE : BLACK;
}

export function colorOperator(color: Color, stroke = false): string {
  const { r, g, b } = resolveColor(color);
  return `${pdfNumber(r)} ${pdfNumber(g)} ${pdfNumber(b)} ${stroke ? "RG" : "rg"}`;
}
