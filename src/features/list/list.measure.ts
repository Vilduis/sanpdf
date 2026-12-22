import type { Command, FlowItem, TextItem } from "../../composition/engine/types.js";
import { measureText } from "../text/fonts/measure-text.js";
import { paragraphNode } from "../text/text.model.js";
import { measureParagraph } from "../text/text.measure.js";
import { textColor, textOptions } from "../text/text-style.js";
import type { TextStyle } from "../text/text-style.js";
import type { ListNode } from "./list.model.js";

const MARKER_SPACING_EM = 0.5;

export function measureList(node: ListNode, width: number, style: TextStyle, path: string): FlowItem[] {
  const { font, size } = textOptions(style, width);
  const markers = node.items.map((_, index) => node.ordered ? `${node.start + index}.` : node.bullet);
  const markerWidths = markers.map(marker => measureText(marker, { font, size }).width);
  const spacing = size * MARKER_SPACING_EM;
  const indent = node.indent === undefined
    ? Math.max(0, ...markerWidths) + spacing
    : node.indent;
  if (indent >= width) throw new RangeError(`La sangría (${indent.toFixed(2)} pt) no deja ancho para el texto (${width.toFixed(2)} pt).`);
  const color = textColor(style);

  return node.items.flatMap((spans, index): FlowItem[] => {
    const itemPath = `${path}.item[${index + 1}]`;
    const paragraph = measureParagraph(paragraphNode([...spans], { padding: { left: indent } }), width, style, itemPath);
    const firstLine = paragraph.layout.lines[0];
    const marker = markers[index] ?? "";
    const markerWidth = markerWidths[index] ?? 0;
    const lead: Command[] = firstLine === undefined ? [] : [{
      kind: "text", x: Math.max(0, indent - spacing - markerWidth), y: paragraph.padding.top + firstLine.baseline,
      text: marker, font, size: paragraph.layout.size, color,
    }];
    const item: TextItem = { ...paragraph, lead };
    return index ? [{ kind: "atomic", path, height: node.gap, commands: [] }, item] : [item];
  });
}
