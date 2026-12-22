import { decimalString } from "../../shared/numbers.js";

/** Mayor monto admitido: los céntimos deben representarse exactamente. */
export const MONTO_MAXIMO = 999_999_999_999.99;

/**
 * Céntimos enteros de un monto no negativo, con redondeo decimal "half-up" (1.005 → 101).
 * Se redondea sobre la representación decimal más corta del número, sin notación exponencial.
 * Uso interno de la feature; no forma parte de la API pública.
 */
export function aCentimos(monto: number): number {
  if (!Number.isFinite(monto) || monto < 0 || monto > MONTO_MAXIMO) {
    throw new RangeError("El monto debe ser un número finito entre 0 y 999 999 999 999.99.");
  }
  const [entero = "0", decimales = ""] = decimalString(monto).split(".");
  const [d1 = "0", d2 = "0", d3 = "0"] = decimales;
  return Number(entero + d1 + d2) + (Number(d3) >= 5 ? 1 : 0);
}
