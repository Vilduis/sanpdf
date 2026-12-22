import { DEFAULT_BULLET, DEFAULT_LIST_GAP } from "../../shared/defaults.js";
import type { Span } from "../text/text.model.js";
import type { TextStyle } from "../text/text-style.js";

export interface ListNode {
  readonly kind: "list";
  readonly items: readonly (readonly Span[])[];
  ordered: boolean;
  start: number;
  bullet: string;
  gap: number;
  indent: number | undefined;
  style: TextStyle;
}

export function createListNode(items: readonly (readonly Span[])[]): ListNode {
  return {
    kind: "list", items, ordered: false, start: 1, bullet: DEFAULT_BULLET,
    gap: DEFAULT_LIST_GAP, indent: undefined, style: {},
  };
}
