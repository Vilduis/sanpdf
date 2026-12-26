import { validateFont } from "../features/text/fonts/standard-fonts.js";
import type { StandardFont } from "../features/text/fonts/standard-fonts.js";
import type { TextStyle } from "../features/text/text-style.js";
import { resolveColor } from "../shared/color.js";
import type { Color, RGBColor } from "../shared/color.js";
import { positive } from "../shared/numbers.js";
import { requireString } from "../shared/validate.js";

/**
 * Colores y texto comunes a todo el documento. El estilo que pongas en un elemento concreto siempre gana.
 *
 * @example
 * const doc = new PDF({ theme: { primary: "#16a34a", font: "Times-Roman" } });
 */
export interface PDFTheme {
  /**
   * Color de los títulos, del fondo de la cabecera de las tablas y de las líneas de `divider()`.
   * El texto de esa cabecera será blanco o negro, el que mejor se lea.
   */
  readonly primary?: Color;
  /** Color del texto del documento (negro por defecto). */
  readonly text?: Color;
  /** Fuente estándar del documento. La opción `font` de `new PDF()` tiene prioridad. */
  readonly font?: StandardFont;
  /** Tamaño del texto en puntos; no cambia el de los títulos. La opción `fontSize` de `new PDF()` tiene prioridad. */
  readonly fontSize?: number;
}

interface ResolvedTheme {
  readonly primary: RGBColor | undefined;
  readonly style: TextStyle;
}

const THEME_KEYS: ReadonlySet<string> = new Set<keyof PDFTheme>(["primary", "text", "font", "fontSize"]);

export function resolveTheme(theme: PDFTheme = {}): ResolvedTheme {
  if (typeof theme !== "object" || theme === null || Array.isArray(theme)) throw new TypeError("El tema debe ser un objeto.");
  for (const key of Object.keys(theme)) {
    if (!THEME_KEYS.has(key)) throw new RangeError(`El tema no admite "${key}". Usa ${[...THEME_KEYS].join(", ")}.`);
  }
  const { primary, text, font, fontSize } = theme;
  if (font !== undefined) requireString(font, "La fuente del tema");
  return {
    primary: primary === undefined ? undefined : resolveColor(primary),
    style: {
      ...(text === undefined ? {} : { color: resolveColor(text) }),
      ...(font === undefined ? {} : { font: validateFont(font) }),
      ...(fontSize === undefined ? {} : { fontSize: positive(fontSize, "El tamaño de fuente del tema") }),
    },
  };
}
