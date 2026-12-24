import { separarCentimos } from "./redondeo.js";

/** Moneda de un monto: `"PEN"` (soles) o `"USD"` (dólares). */
export type Moneda = "PEN" | "USD";

interface DatosMoneda {
  readonly simbolo: string;
  readonly nombre: string;
}

const MONEDAS: Readonly<Record<Moneda, DatosMoneda>> = {
  PEN: { simbolo: "S/", nombre: "SOLES" },
  USD: { simbolo: "US$", nombre: "DÓLARES AMERICANOS" },
};

function datosMoneda(moneda: Moneda): DatosMoneda {
  const datos = Object.hasOwn(MONEDAS, moneda) ? MONEDAS[moneda] : undefined;
  if (!datos) throw new RangeError(`Moneda no admitida: "${String(moneda)}". Usa "PEN" o "USD".`);
  return datos;
}

export interface OpcionesFormato {
  /** Moneda del monto (`"PEN"` por defecto). */
  readonly moneda?: Moneda;
  /** Incluye el símbolo de la moneda (`true` por defecto). */
  readonly simbolo?: boolean;
}

/**
 * Da formato peruano a un monto: separador de miles y dos decimales.
 *
 * @example
 * formatearMonto(1234.5); // "S/ 1,234.50"
 */
export function formatearMonto(monto: number, opciones: OpcionesFormato = {}): string {
  const { simbolo } = datosMoneda(opciones.moneda ?? "PEN");
  const partes = separarCentimos(monto, "El monto", true);
  const miles = String(partes.entero).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const numero = `${partes.negativo ? "-" : ""}${miles}.${String(partes.centimos).padStart(2, "0")}`;
  return opciones.simbolo === false ? numero : `${simbolo} ${numero}`;
}

const UNIDADES = ["", "UNO", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE",
  "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISÉIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE",
  "VEINTE", "VEINTIUNO", "VEINTIDÓS", "VEINTITRÉS", "VEINTICUATRO", "VEINTICINCO", "VEINTISÉIS", "VEINTISIETE",
  "VEINTIOCHO", "VEINTINUEVE"] as const;
const DECENAS = ["", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"] as const;
const CENTENAS = ["", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS",
  "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"] as const;

function centenas(valor: number, apocopar: boolean): string {
  if (valor === 100) return "CIEN";
  const centena = CENTENAS[Math.floor(valor / 100)] ?? "";
  const resto = valor % 100;
  let decenas: string;
  if (resto < 30) {
    decenas = UNIDADES[resto] ?? "";
    if (apocopar && resto === 1) decenas = "UN";
    if (apocopar && resto === 21) decenas = "VEINTIÚN";
  } else {
    const unidad = resto % 10;
    const nombreUnidad = apocopar && unidad === 1 ? "UN" : UNIDADES[unidad] ?? "";
    decenas = (DECENAS[Math.floor(resto / 10)] ?? "") + (unidad ? ` Y ${nombreUnidad}` : "");
  }
  return [centena, decenas].filter(Boolean).join(" ");
}

/**
 * Escribe en letras un entero entre 0 y 999 999 999 999.
 *
 * @example
 * numeroEnLetras(21); // "VEINTIUNO"
 */
export function numeroEnLetras(valor: number): string {
  if (!Number.isSafeInteger(valor) || valor < 0 || valor > 999_999_999_999) {
    throw new RangeError("numeroEnLetras() admite enteros entre 0 y 999 999 999 999.");
  }
  if (valor === 0) return "CERO";
  const millones = Math.floor(valor / 1_000_000);
  const resto = valor % 1_000_000;
  const partes: string[] = [];
  if (millones) partes.push(millones === 1 ? "UN MILLÓN" : `${miles(millones, true)} MILLONES`);
  if (resto) partes.push(miles(resto, false));
  return partes.join(" ");
}

function miles(valor: number, apocopar: boolean): string {
  const millares = Math.floor(valor / 1000);
  const resto = valor % 1000;
  const partes: string[] = [];
  if (millares) partes.push(millares === 1 ? "MIL" : `${centenas(millares, true)} MIL`);
  if (resto) partes.push(centenas(resto, apocopar));
  return partes.join(" ");
}

export interface OpcionesLetras {
  /** Moneda del monto (`"PEN"` por defecto). */
  readonly moneda?: Moneda;
  /** Palabra entre el entero y los céntimos: `"CON"` (por defecto) o `"Y"`. */
  readonly conector?: "CON" | "Y";
}

/**
 * Escribe un monto en letras, como en la leyenda de los comprobantes.
 *
 * @example
 * montoEnLetras(1250.5); // "MIL DOSCIENTOS CINCUENTA CON 50/100 SOLES"
 */
export function montoEnLetras(monto: number, opciones: OpcionesLetras = {}): string {
  const { nombre } = datosMoneda(opciones.moneda ?? "PEN");
  const conector = opciones.conector ?? "CON";
  if (conector !== "CON" && conector !== "Y") throw new RangeError('El conector debe ser "CON" o "Y".');
  const partes = separarCentimos(monto, "El monto", true);
  if (partes.negativo) throw new RangeError("El monto en letras no admite valores negativos.");
  return `${numeroEnLetras(partes.entero)} ${conector} ${String(partes.centimos).padStart(2, "0")}/100 ${nombre}`;
}
