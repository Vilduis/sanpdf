import type { FlowItem } from "../../composition/engine/types.js";
import { fittedSize } from "../../shared/fitted-size.js";
import type { Size } from "../../shared/fitted-size.js";
import { alignOffset } from "../text/layout/alignment.js";
import type { SVGNode } from "./svg.model.js";

export function svgSize(node: SVGNode, availableWidth: number, availableHeight: number): Size {
  return fittedSize(node.drawing, node, availableWidth, availableHeight);
}

export function measureSVG(node: SVGNode, available: number, maxHeight: number, path: string): FlowItem[] {
  const { width, height } = svgSize(node, available, maxHeight);
  return [{ kind: "atomic", path, height, commands: [
    { kind: "form", x: alignOffset(node.align, available, width), y: 0, width, height, form: node.drawing.form },
  ] }];
}
