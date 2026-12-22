import { MONTO_MAXIMO, aCentimos } from "./redondeo.js";

/** Monedas usadas en comprobantes peruanos (códigos ISO 4217). */
export type Moneda = "PEN" | "USD";

interface DatosMoneda {
  readonly simbolo: string;
  /** Nombre en plural para el monto en letras. */
  readonly nombre: string;
}

const MONEDAS: Readonly<Record<Moneda, DatosMoneda>> = {
  PEN: { simbolo: "S/", nombre: "SOLES" },
  USD: { simbolo: "US$", nombre: "DÓLARES AMERICANOS" },
};

function datosMoneda(moneda: Moneda): DatosMoneda {
  const datos = Object.hasOwn(MONEDAS, moneda) ? MONEDAS[moneda] : undefined;
  if (!datos) throw new Error(`Moneda no admitida: ${String(moneda)}. Usa "PEN" o "USD".`);
  return datos;
}

/** Separa un monto en parte entera y céntimos, redondeando al céntimo más cercano. */
function centimos(monto: number): { readonly entero: number; readonly centimos: number; readonly negativo: boolean } {
  if (!Number.isFinite(monto)) throw new RangeError("El monto debe ser un número finito.");
  if (Math.abs(monto) > MONTO_MAXIMO) throw new RangeError("El monto supera 999 999 999 999.99.");
  // Redondeo decimal (1.005 → 1.01), sin el error binario de Math.round(monto * 100).
  const total = aCentimos(Math.abs(monto));
  return { entero: Math.floor(total / 100), centimos: total % 100, negativo: monto < 0 && total > 0 };
}

export interface OpcionesFormato {
  /** "PEN" por defecto. */
  readonly moneda?: Moneda;
  /** Incluye el símbolo de la moneda (true por defecto). */
  readonly simbolo?: boolean;
}

/**
 * Formato peruano con separador de miles y dos decimales:
 * formatearMonto(1234.5) → "S/ 1,234.50"; formatearMonto(-8, { moneda: "USD" }) → "US$ -8.00".
 */
export function formatearMonto(monto: number, opciones: OpcionesFormato = {}): string {
  const { simbolo } = datosMoneda(opciones.moneda ?? "PEN");
  const partes = centimos(monto);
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

/** 0–999 en letras; "UNO" se apocopa a "UN"/"VEINTIÚN" delante de MIL o MILLÓN. */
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

/** Entero de 0 a 999 999 999 999 en letras mayúsculas. */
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

/** 1–999 999 en letras. */
function miles(valor: number, apocopar: boolean): string {
  const millares = Math.floor(valor / 1000);
  const resto = valor % 1000;
  const partes: string[] = [];
  if (millares) partes.push(millares === 1 ? "MIL" : `${centenas(millares, true)} MIL`);
  if (resto) partes.push(centenas(resto, apocopar));
  return partes.join(" ");
}

export interface OpcionesLetras {
  /** "PEN" por defecto. */
  readonly moneda?: Moneda;
  /** Palabra entre el entero y los céntimos: "CON" (por defecto) o "Y". */
  readonly conector?: "CON" | "Y";
}

/**
 * Importe en letras para la leyenda de comprobantes:
 * montoEnLetras(1250.5) → "MIL DOSCIENTOS CINCUENTA CON 50/100 SOLES".
 */
export function montoEnLetras(monto: number, opciones: OpcionesLetras = {}): string {
  const { nombre } = datosMoneda(opciones.moneda ?? "PEN");
  const conector = opciones.conector ?? "CON";
  if (conector !== "CON" && conector !== "Y") throw new Error('El conector debe ser "CON" o "Y".');
  const partes = centimos(monto);
  if (partes.negativo) throw new RangeError("El monto en letras no admite valores negativos.");
  return `${numeroEnLetras(partes.entero)} ${conector} ${String(partes.centimos).padStart(2, "0")}/100 ${nombre}`;
}
