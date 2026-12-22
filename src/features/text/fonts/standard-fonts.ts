export const StandardFonts = {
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
} as const;

/** Una de las 12 fuentes estándar de PDF, disponibles sin incrustarlas: Helvetica, Times y Courier en sus variantes. */
export type StandardFont = (typeof StandardFonts)[keyof typeof StandardFonts];

const STANDARD_FONTS: ReadonlySet<string> = new Set<StandardFont>(Object.values(StandardFonts));

function isStandardFont(value: unknown): value is StandardFont {
  return typeof value === "string" && STANDARD_FONTS.has(value);
}

export function validateFont(font: StandardFont): StandardFont {
  if (!isStandardFont(font)) throw new RangeError(`Fuente estándar no admitida: "${String(font)}".`);
  return font;
}
