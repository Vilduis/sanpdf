import { measureDivider } from "../../features/divider/divider.js";
import { measureImage } from "../../features/image/image.measure.js";
import { measureList } from "../../features/list/list.measure.js";
import { measurePlaced } from "../../features/position/position.measure.js";
import { measurePageBreak } from "../../features/page-break/page-break.js";
import { measureQRCode } from "../../features/qr-code/qr-code.measure.js";
import { measureTable } from "../../features/table/table.measure.js";
import { measureTextNode } from "../../features/text/text.measure.js";
import type { TextStyle } from "../../features/text/text-style.js";
import { assertNever } from "../../shared/assert.js";
import type { ColumnNode, Node, RowNode } from "../model.js";
import { stack, translate } from "./blocks.js";
import { columnWidths } from "./columns.js";
import { LayoutError } from "./types.js";
import type { Command, FlowItem, MeasureContext } from "./types.js";

/**
 * Convierte un nodo del modelo en elementos de flujo medidos. Cada feature mide sus propios
 * nodos; aquí solo se despacha y se resuelven los contenedores (column, row, space).
 */
export function measure(node: Node, width: number, inherited: TextStyle, path: string, context: MeasureContext): FlowItem[] {
  try {
    const style: TextStyle = "style" in node ? { ...inherited, ...node.style } : inherited;
    switch (node.kind) {
      case "text": return measureTextNode(node, width, style, path, context);
      case "column": return measureColumn(node, width, style, path, context);
      case "row": return measureRow(node, width, style, path, context);
      case "table": return measureTable(node, width, style, path);
      case "image": return measureImage(node, width, path);
      case "qr": return measureQRCode(node, width, path);
      case "divider": return measureDivider(node, width, path);
      case "list": return measureList(node, width, style, path);
      case "placed": return measurePlaced(node, style, path, context);
      case "pageBreak": return measurePageBreak(path);
      case "space": return [{ kind: "atomic", path, height: node.height, commands: [] }];
      default: return assertNever(node, "Elemento desconocido");
    }
  } catch (error) {
    if (error instanceof LayoutError) throw error;
    throw new LayoutError(path, error instanceof Error ? error.message : String(error));
  }
}

function measureColumn(node: ColumnNode, width: number, style: TextStyle, path: string, context: MeasureContext): FlowItem[] {
  let flowing = false;
  return node.children.flatMap((child, index): FlowItem[] => {
    const items = measure(child, width, style, `${path}.column[${index + 1}]`, context);
    // Lo colocado con at() no ocupa espacio: tampoco añade separación.
    if (child.kind === "placed") return items;
    if (child.kind === "space") { flowing = false; return items; }
    const gap: FlowItem[] = flowing ? [{ kind: "atomic", path, height: node.gap, commands: [] }] : [];
    flowing = true;
    return [...gap, ...items];
  });
}

/** Una fila es indivisible: su altura es la del elemento más alto. */
function measureRow(node: RowNode, width: number, style: TextStyle, path: string, context: MeasureContext): FlowItem[] {
  const widths = columnWidths(node.children.map(child => child.width), width, node.gap);
  const commands: Command[] = [];
  let x = 0;
  let height = 0;
  node.children.forEach((child, index) => {
    const childWidth = widths[index] ?? 0;
    const block = stack(measure(child.node, childWidth, style, `${path}.row[${index + 1}]`, context));
    commands.push(...translate(block.commands, x, 0));
    height = Math.max(height, block.height);
    x += childWidth + node.gap;
  });
  return [{ kind: "atomic", path, height, commands }];
}
