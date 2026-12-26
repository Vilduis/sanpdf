import type { Color } from "../../shared/color.js";
import type { Spacing } from "../../shared/spacing.js";
import { normalizeURL } from "../../core/url.js";
import { validateSpanStyle } from "./text-style.js";
import type { SpanStyle, TextStyle } from "./text-style.js";

/** Un fragmento de texto con estilo propio y, si quieres, un enlace. */
export interface Span {
  /** Texto del fragmento. */
  readonly text: string;
  /** Estilo propio del fragmento; tiene prioridad sobre el del párrafo. */
  readonly style?: SpanStyle;
  /** Dirección que se abre al hacer clic en el fragmento. */
  readonly link?: string;
}

/**
 * Texto simple o una lista de fragmentos con estilos propios.
 *
 * @example
 * ["El ", { text: "total", style: { bold: true } }, " es S/ 10"]
 */
export type TextContent = string | readonly (string | Span)[];

interface BoxStyle {
  readonly padding?: Spacing;
  readonly fill?: Color;
  readonly border?: Color;
  readonly borderWidth?: number;
}

export interface TextNode {
  readonly kind: "text";
  spans: Span[];
  style: TextStyle;
  box: BoxStyle;
  keepTogether: boolean;
  pageNumber: boolean;
  readonly heading: boolean;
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
    kind: "text", spans, style: {}, box: {}, keepTogether: pageNumber, pageNumber, heading: false,
    link: undefined, bookmark: undefined,
  };
}

export function headingNode(spans: Span[]): TextNode {
  return { ...createTextNode(spans), heading: true };
}

export function paragraphNode(spans: Span[], box: BoxStyle = {}): TextNode {
  return { ...createTextNode(spans), box };
}
