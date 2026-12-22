import type { TextAlignment } from "../text/layout/text-layout.js";
import { loadImage } from "./pdf-image.js";
import type { PDFImage } from "./pdf-image.js";

export type ImageCache = WeakMap<Uint8Array, PDFImage>;

export interface ImageNode {
  readonly kind: "image";
  readonly image: PDFImage;
  width: number | undefined;
  height: number | undefined;
  align: TextAlignment;
}

export function createImageNode(bytes: Uint8Array, cache: ImageCache): ImageNode {
  let image = cache.get(bytes);
  if (image === undefined) {
    image = loadImage(bytes);
    cache.set(bytes, image);
  }
  return { kind: "image", image, width: undefined, height: undefined, align: "left" };
}
