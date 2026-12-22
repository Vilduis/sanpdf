import type { FlowItem } from "../../composition/engine/types.js";

/** @internal */
export interface PageBreakNode {
  readonly kind: "pageBreak";
}

export function createPageBreakNode(): PageBreakNode {
  return { kind: "pageBreak" };
}

export function measurePageBreak(path: string): FlowItem[] {
  return [{ kind: "break", path }];
}
