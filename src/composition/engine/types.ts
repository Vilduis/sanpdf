import type { QRMatrix } from "../../features/qr-code/qr-encoder.js";
import type { RGBColor } from "../../shared/color.js";
import type { StandardFont } from "../../features/text/fonts/standard-fonts.js";
import type { PDFImage } from "../../features/image/pdf-image.js";
import type { RichLayout } from "../../features/text/layout/rich-text.js";
import type { Insets } from "../../shared/spacing.js";
import type { TextStyle } from "../../features/text/text-style.js";

interface TextCommand {
  readonly kind: "text";
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly font: StandardFont;
  readonly size: number;
  readonly color: RGBColor;
}
interface NumberCommand {
  readonly kind: "number";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly format: string;
  readonly style: TextStyle;
}
interface RectangleCommand {
  readonly kind: "rectangle";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fill: RGBColor | undefined;
  readonly border: RGBColor | undefined;
  readonly borderWidth: number;
}
interface LineCommand {
  readonly kind: "line";
  readonly x: number;
  readonly y: number;
  /** Desplazamiento desde el punto inicial hasta el final. */
  readonly dx: number;
  readonly dy: number;
  readonly thickness: number;
  readonly color: RGBColor;
}
interface ImageCommand {
  readonly kind: "image";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly image: PDFImage;
}
interface QRCodeCommand {
  readonly kind: "qr";
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly matrix: QRMatrix;
  readonly color: RGBColor;
}
interface LinkCommand {
  readonly kind: "link";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly url: string;
}
interface BookmarkCommand {
  readonly kind: "bookmark";
  readonly x: number;
  readonly y: number;
  readonly title: string;
}
export type Command = TextCommand | NumberCommand | RectangleCommand | LineCommand
  | ImageCommand | QRCodeCommand | LinkCommand | BookmarkCommand;
export interface Block {
  readonly height: number;
  readonly commands: readonly Command[];
}
interface AtomicItem extends Block { readonly kind: "atomic"; readonly path: string; }
export interface TextItem {
  readonly kind: "text";
  readonly path: string;
  readonly width: number;
  readonly layout: RichLayout;
  readonly padding: Insets;
  readonly fill: RGBColor | undefined;
  readonly border: RGBColor | undefined;
  readonly borderWidth: number;
  readonly keepTogether: boolean;
  readonly bookmark: string | undefined;
  /** Comandos que acompañan solo al primer fragmento (por ejemplo, la viñeta de una lista). */
  readonly lead: readonly Command[];
}
export interface TableCell {
  readonly x: number;
  readonly width: number;
  readonly item: TextItem;
  readonly row: number;
  readonly rowSpan: number;
  /** Fondo propio de la celda; sustituye al de la fila. */
  readonly fill: RGBColor | undefined;
}
export interface TableRow {
  readonly path: string;
  readonly cells: readonly TableCell[];
  readonly heights: readonly number[];
  readonly fill: RGBColor | undefined;
  readonly border: RGBColor;
  readonly borderWidth: number;
}
export interface TableItem {
  readonly kind: "table";
  readonly path: string;
  readonly header: Block;
  readonly rows: readonly TableRow[];
  readonly bodyCount: number;
}
/** Salto de página forzado. */
interface BreakItem { readonly kind: "break"; readonly path: string; }
/** Comandos en coordenadas absolutas de la página actual; no ocupan espacio en el flujo. */
interface OverlayItem { readonly kind: "overlay"; readonly path: string; readonly commands: readonly Command[]; }
export type FlowItem = AtomicItem | TextItem | TableItem | BreakItem | OverlayItem;
export interface PagePlan {
  readonly width: number;
  readonly height: number;
  readonly commands: readonly Command[];
}

export interface MeasureContext {
  readonly inSection: boolean;
  readonly pageWidth: number;
  readonly marginRight: number;
}

export class LayoutError extends Error {
  constructor(readonly path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = "LayoutError";
  }
}
