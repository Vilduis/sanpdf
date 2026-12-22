import type { TextAlignment } from "../text/layout/text-layout.js";
import type { PDFImage } from "./pdf-image.js";

/** @internal */
export interface ImageNode {
  readonly kind: "image";
  readonly image: PDFImage;
  width: number | undefined;
  height: number | undefined;
  align: TextAlignment;
}

export function createImageNode(image: PDFImage): ImageNode {
  return { kind: "image", image, width: undefined, height: undefined, align: "left" };
}
