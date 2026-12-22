import { rgb } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import type { ImageNode } from "../image/image.model.js";
import type { QRCodeNode } from "../qr-code/qr-code.model.js";
import { DEFAULT_BORDER_WIDTH } from "../text/text.model.js";
import type { TextNode } from "../text/text.model.js";

/** Grosor predeterminado de las líneas colocadas con at(). */
const DEFAULT_LINE_THICKNESS = 1;

/** @internal */
interface PlacedText { readonly kind: "text"; readonly node: TextNode; width: number | undefined; }
/** @internal */
interface PlacedImage { readonly kind: "image"; readonly node: ImageNode; }
/** @internal */
interface PlacedQR { readonly kind: "qr"; readonly node: QRCodeNode; }
/** @internal */
export interface PlacedBox {
  readonly kind: "box";
  readonly width: number;
  readonly height: number;
  fill: Color | undefined;
  border: Color | undefined;
  borderWidth: number;
}
/** @internal */
export interface PlacedLine {
  readonly kind: "line";
  readonly x2: number;
  readonly y2: number;
  color: Color;
  thickness: number;
}
/** @internal */
export type PlacedShape = PlacedText | PlacedImage | PlacedQR | PlacedBox | PlacedLine;

/** @internal Elemento en posición exacta de la página: no ocupa espacio en el flujo. */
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
  return { kind: "line", x2, y2, color: rgb(0, 0, 0), thickness: DEFAULT_LINE_THICKNESS };
}
