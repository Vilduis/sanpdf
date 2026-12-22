import { textFragment } from "../../composition/engine/blocks.js";
import type { FlowItem, MeasureContext, TextItem } from "../../composition/engine/types.js";
import { resolveColor } from "../../shared/color.js";
import { hasLoneSurrogate } from "../../shared/encoding.js";
import { resolveInsets } from "../../shared/spacing.js";
import { layoutRuns } from "./layout/rich-text.js";
import type { TextRun } from "./layout/rich-text.js";
import { DEFAULT_BORDER_WIDTH } from "./text.model.js";
import type { TextNode } from "./text.model.js";
import { positive } from "../../shared/numbers.js";
import { styleFont, textColor, textOptions } from "./text-style.js";
import type { TextStyle } from "./text-style.js";

/** Ancho reservado por número de página: seis dígitos. */
const PAGE_NUMBER_SAMPLE = "888888";

export function measureTextNode(node: TextNode, width: number, style: TextStyle, path: string, context: MeasureContext): FlowItem[] {
  if (node.bookmark !== undefined) {
    if (context.inSection) throw new Error("bookmark() no se admite en el encabezado o pie: se repetiría en cada página.");
    if (!node.bookmark.trim()) throw new Error("El marcador necesita un título.");
    if (hasLoneSurrogate(node.bookmark)) throw new Error("El título del marcador contiene Unicode inválido.");
  }
  if (!node.pageNumber) return [measureParagraph(node, width, style, path)];
  // Se mide con seis dígitos por número; el texto real se escribe al conocer el total.
  const format = node.spans.map(span => span.text).join("");
  const sample = format.replaceAll("{page}", PAGE_NUMBER_SAMPLE).replaceAll("{pages}", PAGE_NUMBER_SAMPLE);
  const item = measureParagraph({ ...node, spans: [{ text: sample }] }, width, style, path);
  if (item.layout.lines.length !== 1) throw new Error("La numeración debe caber en una línea, reservando hasta seis dígitos.");
  const block = textFragment(item);
  return [{ kind: "atomic", path, height: block.height, commands: [
    ...block.commands.filter(command => command.kind === "rectangle"),
    { kind: "number", x: item.padding.left, y: item.padding.top,
      width: width - item.padding.left - item.padding.right, height: item.layout.height, format, style },
  ] }];
}

/** Ajusta un párrafo al ancho dado, incluido su padding. */
export function measureParagraph(node: TextNode, width: number, style: TextStyle, path: string): TextItem {
  const padding = resolveInsets(node.box.padding);
  const fill = node.box.fill === undefined ? undefined : resolveColor(node.box.fill);
  const border = node.box.border === undefined ? undefined : resolveColor(node.box.border);
  const borderWidth = positive(node.box.borderWidth ?? DEFAULT_BORDER_WIDTH, "El grosor del borde");
  const runs: TextRun[] = node.spans.map(span => {
    const spanStyle: TextStyle = { ...style, ...span.style };
    return { text: span.text, font: styleFont(spanStyle), color: textColor(spanStyle), link: span.link ?? node.link };
  });
  const layout = layoutRuns(runs, textOptions(style, width - padding.left - padding.right));
  return { kind: "text", path, width, padding, fill, border, borderWidth, layout, keepTogether: node.keepTogether, bookmark: node.bookmark, lead: [] };
}
