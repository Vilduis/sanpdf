export type StandardFont =
  | "Helvetica" | "Helvetica-Bold" | "Helvetica-Oblique" | "Helvetica-BoldOblique"
  | "Times-Roman" | "Times-Bold" | "Times-Italic" | "Times-BoldItalic"
  | "Courier" | "Courier-Bold" | "Courier-Oblique" | "Courier-BoldOblique";

interface StandardFontNames {
  readonly Helvetica: "Helvetica";
  readonly HelveticaBold: "Helvetica-Bold";
  readonly HelveticaOblique: "Helvetica-Oblique";
  readonly HelveticaBoldOblique: "Helvetica-BoldOblique";
  readonly TimesRoman: "Times-Roman";
  readonly TimesBold: "Times-Bold";
  readonly TimesItalic: "Times-Italic";
  readonly TimesBoldItalic: "Times-BoldItalic";
  readonly Courier: "Courier";
  readonly CourierBold: "Courier-Bold";
  readonly CourierOblique: "Courier-Oblique";
  readonly CourierBoldOblique: "Courier-BoldOblique";
}

/** Las 12 fuentes estándar de PDF disponibles sin incrustar. */
export const StandardFonts: StandardFontNames = Object.freeze({
  Helvetica: "Helvetica",
  HelveticaBold: "Helvetica-Bold",
  HelveticaOblique: "Helvetica-Oblique",
  HelveticaBoldOblique: "Helvetica-BoldOblique",
  TimesRoman: "Times-Roman",
  TimesBold: "Times-Bold",
  TimesItalic: "Times-Italic",
  TimesBoldItalic: "Times-BoldItalic",
  Courier: "Courier",
  CourierBold: "Courier-Bold",
  CourierOblique: "Courier-Oblique",
  CourierBoldOblique: "Courier-BoldOblique",
});

const STANDARD_FONTS: ReadonlySet<string> = new Set<StandardFont>(Object.values(StandardFonts));

function isStandardFont(value: unknown): value is StandardFont {
  return typeof value === "string" && STANDARD_FONTS.has(value);
}

export function validateFont(font: StandardFont): StandardFont {
  if (!isStandardFont(font)) throw new RangeError(`Fuente estándar no admitida: ${String(font)}`);
  return font;
}
