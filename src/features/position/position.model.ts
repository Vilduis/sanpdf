import { BLACK } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { DEFAULT_BORDER_WIDTH, DEFAULT_LINE_THICKNESS } from "../../shared/defaults.js";
import type { ImageNode } from "../image/image.model.js";
import type { QRCodeNode } from "../qr-code/qr-code.model.js";
import type { SVGNode } from "../svg/svg.model.js";
import type { TextNode } from "../text/text.model.js";

interface PlacedText { readonly kind: "text"; readonly node: TextNode; width: number | undefined; }
interface PlacedImage { readonly kind: "image"; readonly node: ImageNode; }
interface PlacedSVG { readonly kind: "svg"; readonly node: SVGNode; }
interface PlacedQR { readonly kind: "qr"; readonly node: QRCodeNode; }

export interface PlacedBox {
  readonly kind: "box";
  readonly width: number;
  readonly height: number;
  fill: Color | undefined;
  border: Color | undefined;
  borderWidth: number;
}

interface PlacedLine {
  readonly kind: "line";
  readonly x2: number;
  readonly y2: number;
  color: Color;
  thickness: number;
}

export type PlacedShape = PlacedText | PlacedImage | PlacedSVG | PlacedQR | PlacedBox | PlacedLine;

export interface PlacedNode {
  readonly kind: "placed";
  readonly x: number;
  readonly y: number;
  readonly shape: PlacedShape;
}

export function createPlacedBox(width: number, height: number): PlacedBox {
  return { kind: "box", width, height, fill: undefined, border: undefined, borderWidth: DEFAULT_BORDER_WIDTH };
}

export function createPlacedLine(x2: number, y2: number): PlacedLine {
  return { kind: "line", x2, y2, color: BLACK, thickness: DEFAULT_LINE_THICKNESS };
}
