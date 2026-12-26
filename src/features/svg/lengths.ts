import { invalid } from "./errors.js";

const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;

const UNIT_PIXELS: Readonly<Record<string, number>> = {
  "": 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, q: 96 / 101.6,
};

interface LengthContext {
  readonly percentBase: number;
  readonly fontSize: number;
}

export function parseNumber(value: string, label: string): number {
  const text = value.trim();
  const found = NUMBER.exec(text)?.[0];
  if (found === undefined || found.length !== text.length || !Number.isFinite(Number(found))) {
    invalid(`${label} no es un número: "${value}".`);
  }
  return Number(found);
}

export function parseLength(value: string, label: string, context: LengthContext): number {
  const text = value.trim();
  const found = NUMBER.exec(text)?.[0];
  if (found === undefined || !Number.isFinite(Number(found))) invalid(`${label} no es una medida: "${value}".`);
  const amount = Number(found);
  const unit = text.slice(found.length).toLowerCase();
  if (unit === "%") return amount / 100 * context.percentBase;
  if (unit === "em") return amount * context.fontSize;
  if (unit === "rem") return amount * 16;
  if (unit === "ex") return amount * context.fontSize / 2;
  if (!Object.hasOwn(UNIT_PIXELS, unit)) invalid(`unidad desconocida en ${label}: "${value}".`);
  return amount * UNIT_PIXELS[unit]!;
}

export function splitList(value: string): string[] {
  return value.split(/[\s,]+/).filter(Boolean);
}
