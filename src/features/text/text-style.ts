import { resolveColor, rgb } from "../../shared/color.js";
import { positive } from "../../shared/numbers.js";
import { requireBoolean } from "../../shared/validate.js";
import type { Color, RGBColor } from "../../shared/color.js";
import { StandardFonts, validateFont } from "./fonts/standard-fonts.js";
import type { StandardFont } from "./fonts/standard-fonts.js";
import { validateAlignment } from "./layout/alignment.js";
import type { TextAlignment } from "./layout/text-layout.js";

/** Estilo de un bloque de texto. Se hereda de la página y de los contenedores. */
export interface TextStyle {
  readonly font?: StandardFont;
  readonly fontSize?: number;
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly color?: Color;
  readonly align?: TextAlignment;
  readonly lineHeight?: number;
}

/** Estilo de un fragmento dentro de un párrafo. Tamaño, interlineado y alineación son del párrafo. */
export type SpanStyle = Pick<TextStyle, "font" | "bold" | "italic" | "color">;

const SPAN_STYLE_KEYS: ReadonlySet<string> = new Set<keyof SpanStyle>(["font", "bold", "italic", "color"]);

export const DEFAULT_FONT_SIZE = 12;
const BLACK: RGBColor = rgb(0, 0, 0);

const boldFonts: Readonly<Record<StandardFont, StandardFont>> = {
  Helvetica: StandardFonts.HelveticaBold,
  "Helvetica-Bold": StandardFonts.HelveticaBold,
  "Helvetica-Oblique": StandardFonts.HelveticaBoldOblique,
  "Helvetica-BoldOblique": StandardFonts.HelveticaBoldOblique,
  "Times-Roman": StandardFonts.TimesBold,
  "Times-Bold": StandardFonts.TimesBold,
  "Times-Italic": StandardFonts.TimesBoldItalic,
  "Times-BoldItalic": StandardFonts.TimesBoldItalic,
  Courier: StandardFonts.CourierBold,
  "Courier-Bold": StandardFonts.CourierBold,
  "Courier-Oblique": StandardFonts.CourierBoldOblique,
  "Courier-BoldOblique": StandardFonts.CourierBoldOblique,
};

const italicFonts: Readonly<Record<StandardFont, StandardFont>> = {
  Helvetica: StandardFonts.HelveticaOblique,
  "Helvetica-Bold": StandardFonts.HelveticaBoldOblique,
  "Helvetica-Oblique": StandardFonts.HelveticaOblique,
  "Helvetica-BoldOblique": StandardFonts.HelveticaBoldOblique,
  "Times-Roman": StandardFonts.TimesItalic,
  "Times-Bold": StandardFonts.TimesBoldItalic,
  "Times-Italic": StandardFonts.TimesItalic,
  "Times-BoldItalic": StandardFonts.TimesBoldItalic,
  Courier: StandardFonts.CourierOblique,
  "Courier-Bold": StandardFonts.CourierBoldOblique,
  "Courier-Oblique": StandardFonts.CourierOblique,
  "Courier-BoldOblique": StandardFonts.CourierBoldOblique,
};

/** Variante de la familia según bold/italic; conserva lo que la fuente ya tenga. */
export function styleFont(style: Pick<TextStyle, "font" | "bold" | "italic">): StandardFont {
  const font = style.font ?? StandardFonts.Helvetica;
  validateFont(font);
  const bold = style.bold ? boldFonts[font] : font;
  return style.italic ? italicFonts[bold] : bold;
}

/** Opciones de párrafo con todos los valores predeterminados aplicados. */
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

const STYLE_KEYS: ReadonlySet<string> = new Set<keyof TextStyle>(["font", "fontSize", "bold", "italic", "color", "align", "lineHeight"]);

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
