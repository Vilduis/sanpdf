const PDF_DECIMALS = 6;
const PDF_MAX_MAGNITUDE = 1e21;

export const TOLERANCE = 1e-8;

export function fitsWithin(value: number, capacity: number): boolean {
  return value <= capacity + TOLERANCE;
}

export function finite(value: number, label: string): number {
  if (typeof value !== "number") throw new TypeError(`${label} debe ser un número.`);
  if (!Number.isFinite(value)) throw new RangeError(`${label} debe ser un número finito.`);
  return value;
}

export function positive(value: number, label: string): number {
  finite(value, label);
  if (value <= 0) throw new RangeError(`${label} debe ser mayor que cero.`);
  return value;
}

export function nonNegative(value: number, label: string): number {
  finite(value, label);
  if (value < 0) throw new RangeError(`${label} debe ser cero o mayor.`);
  return value;
}

export function integer(value: number, label: string): number {
  finite(value, label);
  if (!Number.isInteger(value)) throw new RangeError(`${label} debe ser un número entero.`);
  return value;
}

export function coordinates(x: number, y: number): { readonly x: number; readonly y: number } {
  return { x: finite(x, "x"), y: finite(y, "y") };
}

export function pdfNumber(value: number): string {
  finite(value, "El número PDF");
  if (Math.abs(value) >= PDF_MAX_MAGNITUDE) {
    throw new RangeError("El número excede el rango admitido por el escritor PDF.");
  }
  if (Number.isInteger(value)) return String(value);
  const text = value.toFixed(PDF_DECIMALS);
  let end = text.length;
  while (text.endsWith("0", end)) end--;
  if (text.endsWith(".", end)) end--;
  const trimmed = text.slice(0, end);
  return trimmed === "-0" ? "0" : trimmed;
}

export function decimalString(value: number): string {
  const text = String(value);
  const match = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(text);
  if (!match) return text;
  const [, sign = "", whole = "", fraction = "", exponent = "0"] = match;
  const digits = whole + fraction;
  const point = whole.length + Number(exponent);
  if (point <= 0) return `${sign}0.${"0".repeat(-point)}${digits}`;
  if (point >= digits.length) return `${sign}${digits}${"0".repeat(point - digits.length)}`;
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

export function formatNumber(value: number, label: string): string {
  finite(value, label);
  return decimalString(Number.isInteger(value) ? value : Number(value.toPrecision(15)));
}
