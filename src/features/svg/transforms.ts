import { invalid } from "./errors.js";
import { parseNumber, splitList } from "./lengths.js";
import type { Box } from "./paths.js";

export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export function multiply(outer: Matrix, inner: Matrix): Matrix {
  const [a, b, c, d, e, f] = outer;
  const [g, h, i, j, k, l] = inner;
  return [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
}

export function translation(x: number, y: number): Matrix {
  return [1, 0, 0, 1, x, y];
}

function scaling(x: number, y: number): Matrix {
  return [x, 0, 0, y, 0, 0];
}

export function apply([a, b, c, d, e, f]: Matrix, x: number, y: number): [number, number] {
  return [a * x + c * y + e, b * x + d * y + f];
}

export function isDegenerate([a, b, c, d]: Matrix): boolean {
  return Math.abs(a * d - b * c) < 1e-12;
}

function rotation(degrees: number): Matrix {
  const radians = degrees * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [cos, sin, -sin, cos, 0, 0];
}

function transformMatrix(name: string, args: number[]): Matrix | undefined {
  const [a = 0, b, c, d, e, f] = args;
  const count = args.length;
  if (name === "matrix" && count === 6) return [a, b!, c!, d!, e!, f!];
  if (name === "translate" && (count === 1 || count === 2)) return translation(a, b ?? 0);
  if (name === "translateX" && count === 1) return translation(a, 0);
  if (name === "translateY" && count === 1) return translation(0, a);
  if (name === "scale" && (count === 1 || count === 2)) return scaling(a, b ?? a);
  if (name === "scaleX" && count === 1) return scaling(a, 1);
  if (name === "scaleY" && count === 1) return scaling(1, a);
  if (name === "rotate" && count === 1) return rotation(a);
  if (name === "rotate" && count === 3) return multiply(multiply(translation(b!, c!), rotation(a)), translation(-b!, -c!));
  if (name === "skewX" && count === 1) return [1, 0, Math.tan(a * Math.PI / 180), 1, 0, 0];
  if (name === "skewY" && count === 1) return [1, Math.tan(a * Math.PI / 180), 0, 1, 0, 0];
  return undefined;
}

export function parseTransform(value: string): Matrix {
  const text = value.trim();
  if (!text || text === "none") return IDENTITY;
  const pattern = /([a-zA-Z]+)\s*\(([^()]*)\)[\s,]*/y;
  let result = IDENTITY;
  while (pattern.lastIndex < text.length) {
    const found = pattern.exec(text) ?? invalid(`transformación desconocida: "${value}".`);
    const args = splitList(found[2]!).map(item => parseNumber(item.replace(/(px|deg)$/, ""), "Una transformación"));
    const matrix = transformMatrix(found[1]!, args) ?? invalid(`transformación desconocida: "${value}".`);
    result = multiply(result, matrix);
  }
  return result;
}

export function parseViewBox(value: string): Box {
  const numbers = splitList(value).map(item => parseNumber(item, "viewBox"));
  const [x, y, width, height] = numbers;
  if (numbers.length !== 4 || !(width! > 0) || !(height! > 0)) invalid(`viewBox incorrecto: "${value}".`);
  return { x: x!, y: y!, width: width!, height: height! };
}

export function fitViewBox(box: Box, port: Box, preserve: string | undefined): Matrix {
  const words = splitList(preserve ?? "").filter(word => word !== "defer");
  const align = words[0] ?? "xMidYMid";
  const mode = words[1] ?? "meet";
  const position: Readonly<Record<string, number>> = { Min: 0, Mid: 0.5, Max: 1 };
  const parts = /^x(Min|Mid|Max)Y(Min|Mid|Max)$/.exec(align);
  if ((!parts && align !== "none") || (mode !== "meet" && mode !== "slice") || words.length > 2) {
    invalid(`preserveAspectRatio incorrecto: "${preserve}".`);
  }
  let scaleX = port.width / box.width;
  let scaleY = port.height / box.height;
  if (parts) scaleX = scaleY = mode === "slice" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
  const offsetX = parts ? (port.width - box.width * scaleX) * position[parts[1]!]! : 0;
  const offsetY = parts ? (port.height - box.height * scaleY) * position[parts[2]!]! : 0;
  return [scaleX, 0, 0, scaleY, port.x + offsetX - box.x * scaleX, port.y + offsetY - box.y * scaleY];
}
