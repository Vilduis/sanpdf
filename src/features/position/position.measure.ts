import { rectangle, textFragment, translate } from "../../composition/engine/blocks.js";
import type { Command, FlowItem, MeasureContext } from "../../composition/engine/types.js";
import { assertNever } from "../../shared/assert.js";
import { BLACK, resolveColor } from "../../shared/color.js";
import { imageSize } from "../image/image.measure.js";
import { encodeQR } from "../qr-code/qr-encoder.js";
import { svgSize } from "../svg/svg.measure.js";
import { measureParagraph } from "../text/text.measure.js";
import type { TextStyle } from "../text/text-style.js";
import type { PlacedNode } from "./position.model.js";

export function measurePlaced(node: PlacedNode, style: TextStyle, path: string, context: MeasureContext): FlowItem[] {
  const { x, y } = node;
  return [{ kind: "overlay", path, commands: translate(shapeCommands(node, style, path, context), x, y) }];
}

function availableTextWidth(x: number, { pageWidth, marginRight }: MeasureContext): number {
  const limit = pageWidth - marginRight;
  const width = (x < limit ? limit : pageWidth) - x;
  if (width <= 0) throw new RangeError("La posición x queda fuera de la página: no hay ancho para el texto.");
  return width;
}

function shapeCommands({ shape, x, y }: PlacedNode, style: TextStyle, path: string, context: MeasureContext): Command[] {
  switch (shape.kind) {
    case "text": {
      const width = shape.width ?? availableTextWidth(x, context);
      const merged: TextStyle = { ...style, ...shape.node.style };
      return [...textFragment(measureParagraph(shape.node, width, merged, path)).commands];
    }
    case "image": {
      const { width, height } = imageSize(shape.node, Infinity, Infinity);
      return [{ kind: "image", x: 0, y: 0, width, height, image: shape.node.image }];
    }
    case "svg": {
      const { width, height } = svgSize(shape.node, Infinity, Infinity);
      return [{ kind: "form", x: 0, y: 0, width, height, form: shape.node.drawing.form }];
    }
    case "qr": {
      const { node } = shape;
      return [{ kind: "qr", x: 0, y: 0, size: node.size,
        matrix: encodeQR(node.content, node.errorCorrection), color: resolveColor(node.color) }];
    }
    case "box": {
      const fill = shape.fill === undefined ? undefined : resolveColor(shape.fill);
      const border = shape.border === undefined ? (fill === undefined ? BLACK : undefined) : resolveColor(shape.border);
      return [rectangle(0, 0, shape.width, shape.height, { fill, border, borderWidth: shape.borderWidth })];
    }
    case "line":
      return [{ kind: "line", x: 0, y: 0, dx: shape.x2 - x, dy: shape.y2 - y,
        thickness: shape.thickness, color: resolveColor(shape.color) }];
    default: return assertNever(shape, "Figura colocada desconocida");
  }
}
