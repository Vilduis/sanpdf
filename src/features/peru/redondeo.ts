import { decimalString } from "../../shared/numbers.js";

const MONTO_MAXIMO = 999_999_999_999.99;
const MONTO_MAXIMO_TEXTO = "999 999 999 999.99";
const CENTIMOS_POR_SOL = 100;

interface Centimos {
  readonly entero: number;
  readonly centimos: number;
  readonly negativo: boolean;
}

function redondearACentimos(monto: number): number {
  const [entero = "0", decimales = ""] = decimalString(monto).split(".");
  const [d1 = "0", d2 = "0", d3 = "0"] = decimales;
  return Number(entero + d1 + d2) + (Number(d3) >= 5 ? 1 : 0);
}

export function separarCentimos(monto: number, nombre: string, admiteNegativos: boolean): Centimos {
  if (!Number.isFinite(monto)) throw new RangeError(`${nombre} debe ser un número finito.`);
  if (admiteNegativos && Math.abs(monto) > MONTO_MAXIMO) throw new RangeError(`${nombre} supera ${MONTO_MAXIMO_TEXTO}.`);
  if (!admiteNegativos && (monto < 0 || monto > MONTO_MAXIMO)) {
    throw new RangeError(`${nombre} debe estar entre 0 y ${MONTO_MAXIMO_TEXTO}.`);
  }
  const total = redondearACentimos(Math.abs(monto));
  return { entero: Math.floor(total / CENTIMOS_POR_SOL), centimos: total % CENTIMOS_POR_SOL, negativo: monto < 0 && total > 0 };
}
