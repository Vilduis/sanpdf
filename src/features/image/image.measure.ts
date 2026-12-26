import type { FlowItem } from "../../composition/engine/types.js";
import { alignOffset } from "../text/layout/alignment.js";
import { fittedSize } from "../../shared/fitted-size.js";
import type { Size } from "../../shared/fitted-size.js";
import type { ImageNode } from "./image.model.js";

export function imageSize(node: ImageNode, availableWidth: number, availableHeight: number): Size {
  return fittedSize(node.image, node, availableWidth, availableHeight);
}

export function measureImage(node: ImageNode, available: number, maxHeight: number, path: string): FlowItem[] {
  const { width, height } = imageSize(node, available, maxHeight);
  return [{ kind: "atomic", path, height, commands: [
    { kind: "image", x: alignOffset(node.align, available, width), y: 0, width, height, image: node.image },
  ] }];
}
