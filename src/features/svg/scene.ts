import type { RGBColor } from "../../shared/color.js";
import type { StandardFont } from "../text/fonts/standard-fonts.js";
import type { Box, Segment } from "./paths.js";
import type { Matrix } from "./transforms.js";

export interface GradientStop {
  readonly offset: number;
  readonly color: RGBColor;
  readonly alpha: number;
}

export interface Gradient {
  readonly radial: boolean;
  readonly coords: readonly number[];
  readonly stops: readonly GradientStop[];
}

export type Paint =
  | { readonly kind: "color"; readonly color: RGBColor; readonly alpha: number }
  | { readonly kind: "gradient"; readonly gradient: Gradient; readonly matrix: Matrix; readonly alpha: number };

export interface Stroke {
  readonly paint: Paint;
  readonly width: number;
  readonly cap: number;
  readonly join: number;
  readonly miterLimit: number;
  readonly dashArray: readonly number[];
  readonly dashPhase: number;
}

export interface TextRun {
  readonly x: number;
  readonly y: number;
  readonly bytes: Uint8Array;
  readonly font: StandardFont;
  readonly size: number;
  readonly opacity: number;
  readonly fill: Paint | undefined;
  readonly stroke: Stroke | undefined;
  readonly strokeFirst: boolean;
}

export type ClipShape =
  | { readonly kind: "path"; readonly path: readonly Segment[]; readonly evenOdd: boolean; readonly matrix: Matrix }
  | { readonly kind: "text"; readonly runs: readonly TextRun[]; readonly matrix: Matrix };

export interface Clip {
  readonly matrix: Matrix;
  readonly shapes: readonly ClipShape[];
  readonly clip: Clip | undefined;
}

interface BaseNode {
  readonly transform: Matrix;
  readonly opacity: number;
  readonly clip: Clip | undefined;
  readonly box: Box | undefined;
}

export interface ShapeNode extends BaseNode {
  readonly kind: "shape";
  readonly path: readonly Segment[];
  readonly evenOdd: boolean;
  readonly fill: Paint | undefined;
  readonly stroke: Stroke | undefined;
  readonly strokeFirst: boolean;
}

export interface TextSceneNode extends BaseNode {
  readonly kind: "text";
  readonly runs: readonly TextRun[];
}

export interface GroupNode extends BaseNode {
  readonly kind: "group";
  readonly children: readonly SceneNode[];
}

export type SceneNode = ShapeNode | TextSceneNode | GroupNode;
