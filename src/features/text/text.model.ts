import type { Color } from "../../shared/color.js";
import type { Spacing } from "../../shared/spacing.js";
import { normalizeURL } from "../../core/url.js";
import { validateSpanStyle } from "./text-style.js";
import type { SpanStyle, TextStyle } from "./text-style.js";

export interface Span {
  readonly text: string;
  readonly style?: SpanStyle;
  /** Dirección que se abre al hacer clic en el fragmento. */
  readonly link?: string;
}

/** Texto simple o una lista de fragmentos: ["El ", { text: "total", style: { bold: true } }, " es…"]. */
export type TextContent = string | readonly (string | Span)[];

/** Decoración de un bloque de texto. */
interface BoxStyle {
  readonly padding?: Spacing;
  readonly fill?: Color;
  readonly border?: Color;
  /** Grosor del borde en puntos (0.5 por defecto). */
  readonly borderWidth?: number;
}

/** Grosor predeterminado de los bordes de composición (texto decorado y celdas). */
export const DEFAULT_BORDER_WIDTH = 0.5;

/** @internal Nodo de texto del modelo de composición. */
export interface TextNode {
  readonly kind: "text";
  spans: Span[];
  style: TextStyle;
  box: BoxStyle;
  keepTogether: boolean;
  pageNumber: boolean;
  link: string | undefined;
  bookmark: string | undefined;
}

export function toSpans(value: TextContent): Span[] {
  if (typeof value === "string") return [{ text: value }];
  if (!Array.isArray(value)) throw new TypeError("El texto debe ser una cadena o una lista de fragmentos.");
  return value.map((item: string | Span, index): Span => typeof item === "string" ? { text: item } : copySpan(item, index + 1));
}

function copySpan(span: Span, position: number): Span {
  if (typeof span !== "object" || span === null || typeof span.text !== "string") {
    throw new TypeError(`El fragmento ${position} necesita un texto.`);
  }
  return {
    text: span.text,
    ...(span.style === undefined ? {} : { style: validateSpanStyle(span.style, position) }),
    ...(span.link === undefined ? {} : { link: normalizeURL(span.link) }),
  };
}

export function createTextNode(spans: Span[], pageNumber = false): TextNode {
  return {
    kind: "text", spans, style: {}, box: {}, keepTogether: pageNumber, pageNumber,
    link: undefined, bookmark: undefined,
  };
}
