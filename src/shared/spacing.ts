import { finite } from "./numbers.js";

export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** Espacio en puntos: un número para los cuatro lados o `{ top, right, bottom, left }` (los lados omitidos valen 0). */
export type Spacing = number | Partial<Insets>;

export function resolveInsets(value: Spacing = 0): Insets {
  if (typeof value !== "number" && (typeof value !== "object" || value === null)) {
    throw new TypeError("El espaciado debe ser un número o un objeto { top, right, bottom, left }.");
  }
  const result: Insets = typeof value === "number"
    ? { top: value, right: value, bottom: value, left: value }
    : { top: value.top ?? 0, right: value.right ?? 0, bottom: value.bottom ?? 0, left: value.left ?? 0 };
  for (const number of Object.values(result)) {
    finite(number, "El espaciado");
    if (number < 0) throw new RangeError("El espaciado no puede ser negativo.");
  }
  return result;
}
