import { fitsWithin, nonNegative, positive } from "../../shared/numbers.js";

/** Ancho de una columna: un número en puntos, `"*"` para repartir el espacio restante o `{ weight }` para una proporción. */
export type ColumnWidth = number | "*" | { readonly weight: number };

export function columnWidths(columns: readonly ColumnWidth[], available: number, gap = 0): number[] {
  if (!columns.length) throw new Error("Define al menos una columna.");
  nonNegative(gap, "El espacio entre columnas");
  let fixed = gap * (columns.length - 1);
  let weights = 0;
  for (const column of columns) {
    if (typeof column === "number") fixed += positive(column, "El ancho de columna");
    else weights += column === "*" ? 1 : positive(column.weight, "El peso de columna");
  }
  const remaining = available - fixed;
  if (weights > 0 && remaining <= 0) {
    throw new RangeError(`Las columnas con "*" o weight no tienen espacio: los anchos fijos y la separación suman ${fixed.toFixed(2)} pt y solo hay ${available.toFixed(2)} pt.`);
  }
  if (!fitsWithin(fixed, available)) {
    throw new RangeError(`Las columnas requieren más ancho del disponible (${available.toFixed(2)} pt).`);
  }
  return columns.map(column => typeof column === "number" ? column
    : remaining * (column === "*" ? 1 : column.weight) / weights);
}
