import type { DividerNode } from "../features/divider/divider.js";
import type { ImageNode } from "../features/image/image.model.js";
import type { ListNode } from "../features/list/list.model.js";
import type { PageBreakNode } from "../features/page-break/page-break.js";
import type { PlacedNode } from "../features/position/position.model.js";
import type { QRCodeNode } from "../features/qr-code/qr-code.model.js";
import type { TableNode } from "../features/table/table.model.js";
import type { TextNode } from "../features/text/text.model.js";
import type { TextStyle } from "../features/text/text-style.js";
import type { PageSize } from "../core/page-sizes.js";
import type { Spacing } from "../shared/spacing.js";
import type { ColumnWidth } from "./engine/columns.js";

/** Separación predeterminada entre elementos de un flujo y entre columnas. */
export const DEFAULT_GAP = 12;
/** Separación entre el encabezado o pie y el contenido. */
export const SECTION_GAP = 12;

/** @internal */
export interface ColumnNode {
  readonly kind: "column";
  children: Node[];
  gap: number;
}
/** @internal */
export interface RowNode {
  readonly kind: "row";
  readonly children: { readonly width: ColumnWidth; readonly node: ColumnNode }[];
  readonly gap: number;
}
/** @internal */
interface SpaceNode {
  readonly kind: "space";
  readonly height: number;
}

/** @internal Unión de todos los elementos que puede contener el documento. */
export type Node = TextNode | ColumnNode | RowNode | TableNode | ImageNode | QRCodeNode | DividerNode | SpaceNode
  | PageBreakNode | ListNode | PlacedNode;

/** @internal */
export interface PageDefinition {
  size: PageSize;
  /** true deja el lado mayor como ancho; false conserva el tamaño tal como se indicó. */
  landscape: boolean;
  margins: Spacing;
  style: TextStyle;
  header: Node | undefined;
  content: Node | undefined;
  footer: Node | undefined;
}

/** Aplica la orientación: horizontal deja el lado mayor como ancho. */
export function orientedSize([width, height]: PageSize, landscape: boolean): PageSize {
  return landscape ? [Math.max(width, height), Math.min(width, height)] : [width, height];
}

export function createColumnNode(): ColumnNode {
  return { kind: "column", children: [], gap: DEFAULT_GAP };
}
