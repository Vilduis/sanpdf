import { positive } from "../shared/numbers.js";

export type PageSize = readonly [width: number, height: number];

/** Máximo admitido por los lectores PDF para cada dimensión. */
const MAX_PAGE_DIMENSION = 14400;

export function validatePageSize(width: number, height: number): void {
  positive(width, "El ancho de página");
  positive(height, "El alto de página");
  if (width > MAX_PAGE_DIMENSION || height > MAX_PAGE_DIMENSION) {
    throw new RangeError(`Las dimensiones de página no pueden superar ${MAX_PAGE_DIMENSION} puntos.`);
  }
}

export type PageSizeName = "A4" | "A5" | "Letter" | "Legal";

/** Dimensiones en puntos (72 puntos = 1 pulgada). */
export const PageSizes: Readonly<Record<PageSizeName, PageSize>> = Object.freeze({
  A4: Object.freeze([595.275591, 841.889764] as const),
  A5: Object.freeze([419.527559, 595.275591] as const),
  Letter: Object.freeze([612, 792] as const),
  Legal: Object.freeze([612, 1008] as const),
});
