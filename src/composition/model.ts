import type { DividerNode } from "../features/divider/divider.js";
import type { ImageCache, ImageNode } from "../features/image/image.model.js";
import type { SVGCache, SVGNode } from "../features/svg/svg.model.js";
import type { ListNode } from "../features/list/list.model.js";
import type { PageBreakNode } from "../features/page-break/page-break.js";
import type { PlacedNode } from "../features/position/position.model.js";
import type { QRCodeNode } from "../features/qr-code/qr-code.model.js";
import type { TableNode } from "../features/table/table.model.js";
import type { TextNode } from "../features/text/text.model.js";
import type { TextStyle } from "../features/text/text-style.js";
import type { PageSize } from "../core/page-sizes.js";
import { DEFAULT_GAP } from "../shared/defaults.js";
import type { RGBColor } from "../shared/color.js";
import type { Spacing } from "../shared/spacing.js";
import type { ColumnWidth } from "./engine/columns.js";

export interface ColumnNode {
  readonly kind: "column";
  children: Node[];
  gap: number;
}

export interface RowNode {
  readonly kind: "row";
  readonly children: { readonly width: ColumnWidth; readonly node: ColumnNode }[];
  readonly gap: number;
}

interface SpaceNode {
  readonly kind: "space";
  readonly height: number;
}

export type Node = TextNode | ColumnNode | RowNode | TableNode | ImageNode | SVGNode | QRCodeNode | DividerNode | SpaceNode
  | PageBreakNode | ListNode | PlacedNode;

export interface ResourceCache {
  readonly images: ImageCache;
  readonly svgs: SVGCache;
}

export function createResourceCache(): ResourceCache {
  return { images: new WeakMap(), svgs: new Map() };
}

export interface PageDefinition {
  size: PageSize;
  landscape: boolean;
  margins: Spacing;
  style: TextStyle;
  primary: RGBColor | undefined;
  header: Node | undefined;
  content: Node | undefined;
  footer: Node | undefined;
}

export function orientedSize([width, height]: PageSize, landscape: boolean): PageSize {
  return landscape ? [Math.max(width, height), Math.min(width, height)] : [width, height];
}

export function createColumnNode(): ColumnNode {
  return { kind: "column", children: [], gap: DEFAULT_GAP };
}
