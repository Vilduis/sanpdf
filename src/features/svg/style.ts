import { NEUTRAL_VALUES } from "./css.js";
import { parseAlpha } from "./colors.js";
import { invalid, requireFixedValue, unsupported } from "./errors.js";
import { parseLength, parseNumber, splitList } from "./lengths.js";
import { IDENTITY, multiply, parseTransform, translation } from "./transforms.js";
import type { Matrix } from "./transforms.js";

export type FontFamily = "Helvetica" | "Times" | "Courier";

export interface InheritedStyle {
  readonly fill: string;
  readonly stroke: string;
  readonly strokeWidth: number;
  readonly lineCap: number;
  readonly lineJoin: number;
  readonly miterLimit: number;
  readonly dashArray: readonly number[];
  readonly dashOffset: number;
  readonly fillEvenOdd: boolean;
  readonly clipEvenOdd: boolean;
  readonly fillOpacity: number;
  readonly strokeOpacity: number;
  readonly color: string;
  readonly visible: boolean;
  readonly family: FontFamily;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly fontSize: number;
  readonly textAnchor: "start" | "middle" | "end";
  readonly dominantBaseline: string;
  readonly strokeFirst: boolean;
  readonly preserveSpace: boolean;
}

export interface OwnStyle {
  readonly display: boolean;
  readonly opacity: number;
  readonly clipPath: string | undefined;
  readonly transform: Matrix;
  readonly alignmentBaseline: string | undefined;
  readonly stopColor: string;
  readonly stopOpacity: number;
  readonly overflowVisible: boolean;
}

export const INITIAL_STYLE: InheritedStyle = {
  fill: "black", stroke: "none", strokeWidth: 1, lineCap: 0, lineJoin: 0, miterLimit: 4, dashArray: [], dashOffset: 0,
  fillEvenOdd: false, clipEvenOdd: false, fillOpacity: 1, strokeOpacity: 1, color: "black", visible: true,
  family: "Helvetica", bold: false, italic: false, fontSize: 16, textAnchor: "start", dominantBaseline: "auto",
  strokeFirst: false, preserveSpace: false,
};

const FONT_SIZES: Readonly<Record<string, number>> = {
  "xx-small": 9, "x-small": 10, small: 13, medium: 16, large: 18, "x-large": 24, "xx-large": 32,
};

function keyword<T>(value: string, label: string, options: Readonly<Record<string, T>>): T {
  const key = value.toLowerCase();
  if (!Object.hasOwn(options, key)) invalid(`valor no admitido en ${label}: "${value}".`);
  return options[key] as T;
}

function fontFamily(value: string): FontFamily {
  const first = value.split(",")[0]!.replace(/["']/g, "").trim().toLowerCase();
  if (/courier|consolas|monospace/.test(first)) return "Courier";
  return /^serif$|^ui-serif$|times|georgia/.test(first) ? "Times" : "Helvetica";
}

function fontSize(value: string, parent: number): number {
  const lower = value.toLowerCase();
  if (Object.hasOwn(FONT_SIZES, lower)) return FONT_SIZES[lower]!;
  if (lower === "smaller") return parent / 1.2;
  if (lower === "larger") return parent * 1.2;
  const size = parseLength(value, "font-size", { percentBase: parent, fontSize: parent });
  return size >= 0 ? size : invalid("font-size no puede ser negativo.");
}

function dashArray(value: string, percentBase: number, size: number): readonly number[] {
  if (value.toLowerCase() === "none") return [];
  const dashes = splitList(value).map(item => parseLength(item, "stroke-dasharray", { percentBase, fontSize: size }));
  if (dashes.some(dash => dash < 0)) invalid("stroke-dasharray no puede tener valores negativos.");
  if (!dashes.some(dash => dash > 0)) return [];
  return dashes.length % 2 ? [...dashes, ...dashes] : dashes;
}

export function checkDeclarations(declared: ReadonlyMap<string, string>): void {
  for (const [name, value] of declared) {
    requireFixedValue(value);
    const neutral = NEUTRAL_VALUES.get(name);
    if (!neutral) continue;
    const lower = value.toLowerCase();
    if (neutral.includes(lower) || ["inherit", "initial", "unset"].includes(lower)) continue;
    if (name === "filter" || name === "mask") unsupported(`<${name}>`);
    unsupported(name.startsWith("marker") ? "<marker>" : name);
  }
}

export function inheritStyle(declared: ReadonlyMap<string, string>, parent: InheritedStyle,
  percentBase: number): InheritedStyle {
  const style: { -readonly [K in keyof InheritedStyle]: InheritedStyle[K] } = { ...parent };
  const read = <K extends keyof InheritedStyle>(name: string, key: K, parse: (value: string) => InheritedStyle[K]) => {
    const value = declared.get(name);
    if (value === undefined) return;
    const lower = value.toLowerCase();
    if (lower === "inherit" || lower === "unset") return;
    style[key] = lower === "initial" ? INITIAL_STYLE[key] : parse(value);
  };
  read("font-size", "fontSize", value => fontSize(value, parent.fontSize));
  const length = (value: string, label: string) => parseLength(value, label, { percentBase, fontSize: style.fontSize });
  read("fill", "fill", value => value);
  read("stroke", "stroke", value => value);
  read("color", "color", value => value.toLowerCase() === "currentcolor" ? parent.color : value);
  read("stroke-width", "strokeWidth", value => {
    const width = length(value, "stroke-width");
    return width >= 0 ? width : invalid("stroke-width no puede ser negativo.");
  });
  read("stroke-linecap", "lineCap", value => keyword(value, "stroke-linecap", { butt: 0, round: 1, square: 2 }));
  read("stroke-linejoin", "lineJoin", value => keyword(value, "stroke-linejoin", { miter: 0, round: 1, bevel: 2 }));
  read("stroke-miterlimit", "miterLimit", value => Math.max(1, parseNumber(value, "stroke-miterlimit")));
  read("stroke-dasharray", "dashArray", value => dashArray(value, percentBase, style.fontSize));
  read("stroke-dashoffset", "dashOffset", value => length(value, "stroke-dashoffset"));
  const rules = { nonzero: false, evenodd: true };
  read("fill-rule", "fillEvenOdd", value => keyword(value, "fill-rule", rules));
  read("clip-rule", "clipEvenOdd", value => keyword(value, "clip-rule", rules));
  read("fill-opacity", "fillOpacity", value => parseAlpha(value, "fill-opacity"));
  read("stroke-opacity", "strokeOpacity", value => parseAlpha(value, "stroke-opacity"));
  read("visibility", "visible", value => keyword(value, "visibility", { visible: true, hidden: false, collapse: false }));
  read("font-family", "family", fontFamily);
  read("font-weight", "bold", value => {
    const lower = value.toLowerCase();
    if (lower === "lighter" || lower === "normal") return false;
    return lower === "bold" || lower === "bolder" || parseNumber(value, "font-weight") >= 600;
  });
  read("font-style", "italic", value => !value.toLowerCase().startsWith("normal"));
  read("text-anchor", "textAnchor", value => keyword(value, "text-anchor",
    { start: "start", middle: "middle", end: "end" } as const));
  read("dominant-baseline", "dominantBaseline", value => value.toLowerCase());
  read("paint-order", "strokeFirst", value => {
    const order = splitList(value.toLowerCase());
    const stroke = order.indexOf("stroke");
    const fill = order.indexOf("fill");
    return stroke >= 0 && (fill < 0 || stroke < fill);
  });
  return style;
}

function originTransform(transform: Matrix, origin: string | undefined): Matrix {
  if (origin === undefined || transform === IDENTITY) return transform;
  const parts = splitList(origin).map(part => /^[+-]?[\d.]+(?:px)?$/.test(part)
    ? parseNumber(part.replace("px", ""), "transform-origin") : unsupported(`transform-origin: ${origin}`));
  const [x = 0, y = 0] = parts;
  return multiply(multiply(translation(x, y), transform), translation(-x, -y));
}

export function ownStyle(declared: ReadonlyMap<string, string>): OwnStyle {
  const lower = (name: string) => declared.get(name)?.toLowerCase();
  const opacity = declared.get("opacity");
  const stopOpacity = declared.get("stop-opacity");
  const clipPath = declared.get("clip-path");
  const transform = declared.get("transform");
  return {
    display: lower("display") !== "none",
    opacity: opacity === undefined || opacity === "inherit" ? 1 : parseAlpha(opacity, "opacity"),
    clipPath: clipPath === undefined || clipPath.toLowerCase() === "none" ? undefined : clipPath,
    transform: originTransform(transform === undefined ? IDENTITY : parseTransform(transform), declared.get("transform-origin")),
    alignmentBaseline: lower("alignment-baseline"),
    stopColor: declared.get("stop-color") ?? "black",
    stopOpacity: stopOpacity === undefined ? 1 : parseAlpha(stopOpacity, "stop-opacity"),
    overflowVisible: lower("overflow") === "visible",
  };
}
