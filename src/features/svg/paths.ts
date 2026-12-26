import { pdfNumber } from "../../shared/numbers.js";
import { invalid } from "./errors.js";
import { apply } from "./transforms.js";
import type { Matrix } from "./transforms.js";

export type Segment =
  | readonly ["M" | "L", number, number]
  | readonly ["C", number, number, number, number, number, number]
  | readonly ["Z"];

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const QUARTER_CIRCLE = 4 / 3 * (Math.SQRT2 - 1);

const PARAMETERS: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

class Scanner {
  private position = 0;

  constructor(private readonly data: string) {}

  skip(): boolean {
    let comma = false;
    for (;;) {
      const char = this.data[this.position];
      if (char === "," && !comma) comma = true;
      else if (char !== " " && char !== "\t" && char !== "\n" && char !== "\r" && char !== "\f") break;
      this.position++;
    }
    return this.position < this.data.length;
  }

  command(): string | undefined {
    const char = this.data[this.position]!;
    if (!Object.hasOwn(PARAMETERS, char.toUpperCase())) return undefined;
    this.position++;
    return char;
  }

  number(): number {
    this.skip();
    const pattern = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
    pattern.lastIndex = this.position;
    const found = pattern.exec(this.data)?.[0];
    if (found === undefined || !Number.isFinite(Number(found))) this.fail();
    this.position += found.length;
    return Number(found);
  }

  flag(): number {
    this.skip();
    const char = this.data[this.position];
    if (char !== "0" && char !== "1") this.fail();
    this.position++;
    return Number(char);
  }

  fail(): never {
    return invalid(`trazado incorrecto cerca de "${this.data.slice(this.position, this.position + 20)}".`);
  }
}

export function parsePathData(data: string): Segment[] {
  if (data.trim() === "none") return [];
  const scanner = new Scanner(data);
  const segments: Segment[] = [];
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let cubic: [number, number] | undefined;
  let quadratic: [number, number] | undefined;
  let command: string | undefined;
  while (scanner.skip()) {
    const next = scanner.command();
    if (next !== undefined) command = next;
    else if (command === undefined || command.toUpperCase() === "Z") scanner.fail();
    const kind = command!.toUpperCase();
    if (!segments.length && kind !== "M") scanner.fail();
    const relative = command !== kind;
    const originX = relative ? x : 0;
    const originY = relative ? y : 0;
    const point = (): [number, number] => {
      const px = originX + scanner.number();
      return [px, originY + scanner.number()];
    };
    let nextCubic: [number, number] | undefined;
    let nextQuadratic: [number, number] | undefined;
    if (kind === "Z") {
      segments.push(["Z"]);
      [x, y] = [startX, startY];
    } else {
      if (segments.length && segments.at(-1)![0] === "Z" && kind !== "M") segments.push(["M", x, y]);
      if (kind === "M") {
        [x, y] = point();
        [startX, startY] = [x, y];
        segments.push(["M", x, y]);
        command = relative ? "l" : "L";
      } else if (kind === "L") {
        [x, y] = point();
        segments.push(["L", x, y]);
      } else if (kind === "H") {
        x = originX + scanner.number();
        segments.push(["L", x, y]);
      } else if (kind === "V") {
        y = originY + scanner.number();
        segments.push(["L", x, y]);
      } else if (kind === "C" || kind === "S") {
        const first: [number, number] = kind === "C" ? point() : cubic ? [2 * x - cubic[0], 2 * y - cubic[1]] : [x, y];
        const second = point();
        [x, y] = point();
        segments.push(["C", ...first, ...second, x, y]);
        nextCubic = second;
      } else if (kind === "Q" || kind === "T") {
        const control: [number, number] = kind === "Q" ? point()
          : quadratic ? [2 * x - quadratic[0], 2 * y - quadratic[1]] : [x, y];
        const end = point();
        segments.push(["C", x + 2 / 3 * (control[0] - x), y + 2 / 3 * (control[1] - y),
          end[0] + 2 / 3 * (control[0] - end[0]), end[1] + 2 / 3 * (control[1] - end[1]), ...end]);
        [x, y] = end;
        nextQuadratic = control;
      } else {
        const radiusX = scanner.number();
        const radiusY = scanner.number();
        const angle = scanner.number();
        const large = scanner.flag();
        const sweep = scanner.flag();
        const end = point();
        appendArc(segments, [x, y], end, Math.abs(radiusX), Math.abs(radiusY), angle, large === 1, sweep === 1);
        [x, y] = end;
      }
    }
    cubic = nextCubic;
    quadratic = nextQuadratic;
  }
  return segments;
}

function appendArc(segments: Segment[], [x1, y1]: [number, number], [x2, y2]: [number, number],
  radiusX: number, radiusY: number, degrees: number, large: boolean, sweep: boolean): void {
  if (x1 === x2 && y1 === y2) return;
  if (radiusX === 0 || radiusY === 0) {
    segments.push(["L", x2, y2]);
    return;
  }
  const angle = degrees * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const px = cos * (x1 - x2) / 2 + sin * (y1 - y2) / 2;
  const py = -sin * (x1 - x2) / 2 + cos * (y1 - y2) / 2;
  const excess = Math.sqrt(Math.max(1, (px / radiusX) ** 2 + (py / radiusY) ** 2));
  const rx = radiusX * excess;
  const ry = radiusY * excess;
  const denominator = (rx * py) ** 2 + (ry * px) ** 2;
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 - denominator) / denominator);
  const centerX = factor * rx * py / ry;
  const centerY = -factor * ry * px / rx;
  const cx = cos * centerX - sin * centerY + (x1 + x2) / 2;
  const cy = sin * centerX + cos * centerY + (y1 + y2) / 2;
  const start = Math.atan2((py - centerY) / ry, (px - centerX) / rx);
  let delta = Math.atan2((-py - centerY) / ry, (-px - centerX) / rx) - start;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  const count = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-6));
  const step = delta / count;
  const handle = 4 / 3 * Math.tan(step / 4);
  const map = (u: number, v: number): [number, number] => [cx + cos * rx * u - sin * ry * v, cy + sin * rx * u + cos * ry * v];
  for (let i = 0; i < count; i++) {
    const from = start + i * step;
    const to = from + step;
    const end: [number, number] = i === count - 1 ? [x2, y2] : map(Math.cos(to), Math.sin(to));
    segments.push(["C",
      ...map(Math.cos(from) - handle * Math.sin(from), Math.sin(from) + handle * Math.cos(from)),
      ...map(Math.cos(to) + handle * Math.sin(to), Math.sin(to) - handle * Math.cos(to)),
      ...end]);
  }
}

export function ellipsePath(cx: number, cy: number, rx: number, ry: number): Segment[] {
  const hx = rx * QUARTER_CIRCLE;
  const hy = ry * QUARTER_CIRCLE;
  return [
    ["M", cx + rx, cy],
    ["C", cx + rx, cy + hy, cx + hx, cy + ry, cx, cy + ry],
    ["C", cx - hx, cy + ry, cx - rx, cy + hy, cx - rx, cy],
    ["C", cx - rx, cy - hy, cx - hx, cy - ry, cx, cy - ry],
    ["C", cx + hx, cy - ry, cx + rx, cy - hy, cx + rx, cy],
    ["Z"],
  ];
}

export function rectanglePath(x: number, y: number, width: number, height: number, rx: number, ry: number): Segment[] {
  const right = x + width;
  const bottom = y + height;
  if (rx <= 0 || ry <= 0) return [["M", x, y], ["L", right, y], ["L", right, bottom], ["L", x, bottom], ["Z"]];
  const hx = rx * (1 - QUARTER_CIRCLE);
  const hy = ry * (1 - QUARTER_CIRCLE);
  return [
    ["M", x + rx, y], ["L", right - rx, y],
    ["C", right - hx, y, right, y + hy, right, y + ry], ["L", right, bottom - ry],
    ["C", right, bottom - hy, right - hx, bottom, right - rx, bottom], ["L", x + rx, bottom],
    ["C", x + hx, bottom, x, bottom - hy, x, bottom - ry], ["L", x, y + ry],
    ["C", x, y + hy, x + hx, y, x + rx, y],
    ["Z"],
  ];
}

export function polygonPath(points: readonly number[], closed: boolean): Segment[] {
  const segments: Segment[] = [];
  for (let i = 0; i + 1 < points.length; i += 2) segments.push([i ? "L" : "M", points[i]!, points[i + 1]!]);
  if (closed && segments.length) segments.push(["Z"]);
  return segments;
}

export function pathOperators(segments: readonly Segment[], matrix?: Matrix): string {
  const point = (x: number, y: number) => (matrix ? apply(matrix, x, y) : [x, y]).map(pdfNumber).join(" ");
  return segments.map(segment => {
    switch (segment[0]) {
      case "M": return `${point(segment[1], segment[2])} m`;
      case "L": return `${point(segment[1], segment[2])} l`;
      case "C": return `${point(segment[1], segment[2])} ${point(segment[3], segment[4])} ${point(segment[5], segment[6])} c`;
      case "Z": return "h";
    }
  }).join("\n");
}

export function boundingBox(points: readonly (readonly [number, number])[]): Box | undefined {
  if (!points.length) return undefined;
  let [left, top] = points[0]!;
  let [right, bottom] = points[0]!;
  for (const [x, y] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function corners({ x, y, width, height }: Box, matrix: Matrix): [number, number][] {
  return [apply(matrix, x, y), apply(matrix, x + width, y), apply(matrix, x, y + height), apply(matrix, x + width, y + height)];
}

function extrema(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  let roots: number[] = [];
  if (Math.abs(a) < 1e-12) {
    if (b !== 0) roots = [-c / b];
  } else {
    const discriminant = b * b - 4 * a * c;
    if (discriminant >= 0) roots = [(-b + Math.sqrt(discriminant)) / (2 * a), (-b - Math.sqrt(discriminant)) / (2 * a)];
  }
  return roots.filter(t => t > 0 && t < 1);
}

export function pathBox(segments: readonly Segment[]): Box | undefined {
  const points: [number, number][] = [];
  let x = 0;
  let y = 0;
  for (const segment of segments) {
    if (segment[0] === "Z") continue;
    if (segment[0] === "C") {
      const [, x1, y1, x2, y2, x3, y3] = segment;
      for (const t of [...extrema(x, x1, x2, x3), ...extrema(y, y1, y2, y3)]) {
        const u = 1 - t;
        const at = (p0: number, p1: number, p2: number, p3: number) =>
          u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
        points.push([at(x, x1, x2, x3), at(y, y1, y2, y3)]);
      }
      [x, y] = [x3, y3];
    } else [x, y] = [segment[1], segment[2]];
    points.push([x, y]);
  }
  return boundingBox(points);
}
