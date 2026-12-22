export function requireString(value: unknown, label: string): string {
  if (typeof value !== "string") throw new TypeError(`${label} debe ser texto.`);
  return value;
}

export function requireBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") throw new TypeError(`${label} debe ser verdadero o falso.`);
  return value;
}
