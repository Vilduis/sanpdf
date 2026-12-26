export function unsupported(feature: string): never {
  throw new Error(`El SVG usa ${feature}, que no se admite. Conviértelo a PNG y usa image().`);
}

export function invalid(detail: string): never {
  throw new RangeError(`SVG inválido: ${detail}`);
}

export function requireFixedValue(value: string): void {
  const lower = value.toLowerCase();
  for (const name of ["var(", "light-dark("]) {
    if (lower.includes(name)) {
      throw new Error(`El SVG usa ${name}), que no se admite: un PDF necesita colores fijos. `
        + "En Chartree usa generarSVG(opciones, { coloresFijos: true }).");
    }
  }
}
