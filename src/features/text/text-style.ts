import { resolveColor, BLACK } from "../../shared/color.js";
import type { Color, RGBColor } from "../../shared/color.js";
import { DEFAULT_FONT, DEFAULT_FONT_SIZE } from "../../shared/defaults.js";
import { positive } from "../../shared/numbers.js";
import { requireBoolean } from "../../shared/validate.js";
import { StandardFonts, validateFont } from "./fonts/standard-fonts.js";
import type { StandardFont } from "./fonts/standard-fonts.js";
import { validateAlignment } from "./layout/alignment.js";
import type { TextAlignment } from "./layout/text-layout.js";

/** Estilo del texto. Se hereda del documento y de los contenedores; el más cercano al texto tiene prioridad. */
export interface TextStyle {
  /** Fuente estándar; `bold` e `italic` eligen la variante de su familia. */
  readonly font?: StandardFont;
  /** Tamaño en puntos (12 por defecto). */
  readonly fontSize?: number;
  /** Usa la variante en negrita. */
  readonly bold?: boolean;
  /** Usa la variante en cursiva. */
  readonly italic?: boolean;
  /** Color del texto (negro por defecto). */
  readonly color?: Color;
  /** Alineación del párrafo (`"left"` por defecto). */
  readonly align?: TextAlignment;
  /** Distancia entre líneas base, en puntos (1.25 veces el tamaño por defecto). */
  readonly lineHeight?: number;
}

/** Estilo de un fragmento dentro de un párrafo. El tamaño, el interlineado y la alineación son del párrafo. */
export type SpanStyle = Pick<TextStyle, "font" | "bold" | "italic" | "color">;

const SPAN_STYLE_KEYS: ReadonlySet<string> = new Set<keyof SpanStyle>(["font", "bold", "italic", "color"]);
const STYLE_KEYS: ReadonlySet<string> = new Set<keyof TextStyle>(["font", "fontSize", "bold", "italic", "color", "align", "lineHeight"]);

const BOLD_BIT = 1;
const ITALIC_BIT = 2;

const FONT_FAMILIES: readonly (readonly StandardFont[])[] = [
  [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  [StandardFonts.TimesRoman, StandardFonts.TimesBold, StandardFonts.TimesItalic, StandardFonts.TimesBoldItalic],
  [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
];

export function styleFont(style: Pick<TextStyle, "font" | "bold" | "italic">): StandardFont {
  const font = validateFont(style.font ?? DEFAULT_FONT);
  const family = FONT_FAMILIES.find(variants => variants.includes(font))!;
  const variant = family.indexOf(font) | (style.bold ? BOLD_BIT : 0) | (style.italic ? ITALIC_BIT : 0);
  return family[variant]!;
}

interface ResolvedTextOptions {
  readonly width: number;
  readonly font: StandardFont;
  readonly size: number;
  readonly align: TextAlignment;
  readonly lineHeight?: number;
}

export function textOptions(style: TextStyle, width: number): ResolvedTextOptions {
  return {
    width, font: styleFont(style), size: style.fontSize ?? DEFAULT_FONT_SIZE,
    align: style.align ?? "left",
    ...(style.lineHeight === undefined ? {} : { lineHeight: style.lineHeight }),
  };
}

export function textColor(style: TextStyle): RGBColor {
  return resolveColor(style.color ?? BLACK);
}

export function validateTextStyle(style: TextStyle): TextStyle {
  if (typeof style !== "object" || style === null) throw new TypeError("El estilo debe ser un objeto.");
  for (const key of Object.keys(style)) {
    if (!STYLE_KEYS.has(key)) throw new RangeError(`El estilo no admite "${key}".`);
  }
  return {
    ...(style.font === undefined ? {} : { font: validateFont(style.font) }),
    ...(style.fontSize === undefined ? {} : { fontSize: positive(style.fontSize, "El tamaño de fuente") }),
    ...(style.lineHeight === undefined ? {} : { lineHeight: positive(style.lineHeight, "El interlineado") }),
    ...(style.bold === undefined ? {} : { bold: requireBoolean(style.bold, "bold") }),
    ...(style.italic === undefined ? {} : { italic: requireBoolean(style.italic, "italic") }),
    ...(style.color === undefined ? {} : { color: resolveColor(style.color) }),
    ...(style.align === undefined ? {} : { align: validateAlignment(style.align) }),
  };
}

export function validateSpanStyle(style: SpanStyle, position: number): SpanStyle {
  for (const key of Object.keys(style)) {
    if (!SPAN_STYLE_KEYS.has(key)) {
      throw new RangeError(`El fragmento ${position} no admite "${key}": los fragmentos solo cambian font, bold, italic y color; el tamaño, interlineado y alineación son del párrafo.`);
    }
  }
  return validateTextStyle(style);
}
