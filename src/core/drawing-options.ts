import type { StandardFont } from "../features/text/fonts/standard-fonts.js";
import type { Color } from "../shared/color.js";

export interface TextOptions {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly font: StandardFont;
  readonly color: Color;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

export interface LineOptions {
  readonly start: Point;
  readonly end: Point;
  readonly color: Color;
  readonly width: number;
}

export interface RectangleOptions {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fillColor?: Color;
  readonly borderColor?: Color;
  readonly borderWidth: number;
}

export interface ImageOptions {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface QRCodeOptions {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly color: Color;
}

export interface LinkOptions {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly url: string;
}
