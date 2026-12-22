import type { Span } from "../text/text.model.js";
import type { TextStyle } from "../text/text-style.js";

/** Viñeta predeterminada (U+2022, disponible en WinAnsi). */
const DEFAULT_BULLET = "•";
/** Separación predeterminada entre elementos de la lista. */
const DEFAULT_LIST_GAP = 4;

/** @internal */
export interface ListNode {
  readonly kind: "list";
  readonly items: readonly (readonly Span[])[];
  ordered: boolean;
  start: number;
  bullet: string;
  gap: number;
  /** Sangría del texto en puntos; si se omite, se calcula con el marcador más ancho. */
  indent: number | undefined;
  style: TextStyle;
}

export function createListNode(items: readonly (readonly Span[])[]): ListNode {
  return {
    kind: "list", items, ordered: false, start: 1, bullet: DEFAULT_BULLET,
    gap: DEFAULT_LIST_GAP, indent: undefined, style: {},
  };
}
