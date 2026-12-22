const ALLOWED_SCHEMES: ReadonlySet<string> = new Set(["http", "https", "mailto", "tel"]);

/** Exige un esquema y codifica en porcentaje los caracteres que no son ASCII visibles. */
export function normalizeURL(url: string): string {
  if (typeof url !== "string") throw new TypeError("El enlace debe ser texto.");
  const scheme = /^([a-z][a-z0-9+.-]*):\S/i.exec(url.trim())?.[1];
  if (scheme === undefined) {
    throw new RangeError(`Enlace inválido: "${url}". Incluye el esquema, por ejemplo "https://ejemplo.com" o "mailto:ventas@ejemplo.com".`);
  }
  if (!ALLOWED_SCHEMES.has(scheme.toLowerCase())) throw new RangeError("Enlace no permitido: solo http, https, mailto o tel.");
  let result = "";
  for (const char of url.trim()) {
    const code = char.codePointAt(0) ?? 0;
    result += code > 32 && code < 127 ? char : encodeURIComponent(char);
  }
  return result;
}
