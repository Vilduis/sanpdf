import type { TextAlignment } from "./text-layout.js";

const ALIGNMENTS: ReadonlySet<string> = new Set<TextAlignment>(["left", "center", "right"]);

export function validateAlignment(align: TextAlignment): TextAlignment {
  if (!ALIGNMENTS.has(align)) throw new RangeError('Alineación inválida: usa "left", "center" o "right".');
  return align;
}

export function alignOffset(align: TextAlignment, available: number, used: number): number {
  validateAlignment(align);
  return align === "center" ? (available - used) / 2 : align === "right" ? available - used : 0;
}
