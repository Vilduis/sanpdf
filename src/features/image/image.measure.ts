import type { FlowItem } from "../../composition/engine/types.js";
import { alignOffset } from "../text/layout/alignment.js";
import type { ImageNode } from "./image.model.js";

interface Size { readonly width: number; readonly height: number; }

export function imageSize(node: ImageNode, availableWidth: number, availableHeight: number): Size {
  const ratio = node.image.width / node.image.height;
  let size: Size;
  if (node.width !== undefined && node.height !== undefined) {
    const width = Math.min(node.width, node.height * ratio);
    size = { width, height: width / ratio };
  } else if (node.width !== undefined) {
    size = { width: node.width, height: node.width / ratio };
  } else if (node.height !== undefined) {
    size = { width: node.height * ratio, height: node.height };
  } else {
    size = { width: node.image.width, height: node.image.height };
  }
  const scale = Math.min(1, availableWidth / size.width, availableHeight / size.height);
  return { width: size.width * scale, height: size.height * scale };
}

export function measureImage(node: ImageNode, available: number, maxHeight: number, path: string): FlowItem[] {
  const { width, height } = imageSize(node, available, maxHeight);
  return [{ kind: "atomic", path, height, commands: [
    { kind: "image", x: alignOffset(node.align, available, width), y: 0, width, height, image: node.image },
  ] }];
}
