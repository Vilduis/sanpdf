import type { PDFForm } from "../../core/pdf-form.js";
import { requireString } from "../../shared/validate.js";
import type { TextAlignment } from "../text/layout/text-layout.js";
import { compileSVG } from "./compile.js";

export interface SVGDrawing {
  readonly width: number;
  readonly height: number;
  readonly form: PDFForm;
}

export type SVGCache = Map<string, SVGDrawing>;

export interface SVGNode {
  readonly kind: "svg";
  readonly drawing: SVGDrawing;
  width: number | undefined;
  height: number | undefined;
  align: TextAlignment;
}

export function createSVGNode(content: string, cache: SVGCache): SVGNode {
  requireString(content, "El contenido de svg()");
  let drawing = cache.get(content);
  if (drawing === undefined) {
    drawing = compileSVG(content);
    cache.set(content, drawing);
  }
  return { kind: "svg", drawing, width: undefined, height: undefined, align: "left" };
}
