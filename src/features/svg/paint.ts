import { parseAlpha, parseColor } from "./colors.js";
import { invalid, requireFixedValue, unsupported } from "./errors.js";
import { parseLength } from "./lengths.js";
import type { Box } from "./paths.js";
import type { Gradient, GradientStop, Paint, Stroke } from "./scene.js";
import type { InheritedStyle, OwnStyle } from "./style.js";
import { IDENTITY, multiply, parseTransform } from "./transforms.js";
import type { Matrix } from "./transforms.js";
import { elementChildren, requireStaticContent } from "./xml.js";
import type { XMLElement } from "./xml.js";

export interface References {
  find(id: string): XMLElement | undefined;
  computed(element: XMLElement, parent?: InheritedStyle): { readonly style: InheritedStyle; readonly own: OwnStyle };
  charge(cost: number): void;
}

export function parseReference(value: string): { readonly id: string; readonly fallback: string } | undefined {
  const text = value.trim();
  if (!text.toLowerCase().startsWith("url(")) return undefined;
  const close = text.indexOf(")");
  const target = text.slice(4, close).trim().replace(/^(["'])(.*)\1$/, "$2");
  if (close < 0 || !target.startsWith("#") || target.length < 2) unsupported(`una referencia externa (${text})`);
  return { id: target.slice(1), fallback: text.slice(close + 1).trim() };
}

const GRADIENTS: ReadonlySet<string> = new Set(["linearGradient", "radialGradient"]);

function gradientChain(first: XMLElement, references: References): XMLElement[] {
  const chain = [first];
  for (let current = first; ;) {
    const href = current.attributes.get("href")?.trim();
    if (href === undefined) return chain;
    const next = href.startsWith("#") ? references.find(href.slice(1)) : undefined;
    if (!next || !GRADIENTS.has(next.name)) invalid(`el degradado apunta a "${href}", que no es un degradado del SVG.`);
    if (chain.includes(next)) invalid("hay degradados que se referencian entre sí.");
    references.charge(1);
    chain.push(next);
    current = next;
  }
}

function readStops(chain: readonly XMLElement[], references: References): GradientStop[] {
  const owner = chain.find(element => elementChildren(element).some(child => child.name === "stop"));
  let previous = 0;
  return elementChildren(owner ?? chain[0]!).flatMap((child): GradientStop[] => {
    if (child.name === "set" || child.name.startsWith("animate")) unsupported(`<${child.name}>`);
    if (child.name !== "stop") return [];
    requireStaticContent(child);
    references.charge(1);
    const raw = child.attributes.get("offset")?.trim() ?? "0";
    const offset = Math.max(previous, parseAlpha(raw, "offset"));
    previous = offset;
    const { style, own } = references.computed(child);
    const value = own.stopColor.toLowerCase() === "currentcolor" ? style.color : own.stopColor;
    const { color, alpha } = parseColor(value);
    return [{ offset, color, alpha: alpha * own.stopOpacity }];
  });
}

function solid(stop: GradientStop, opacity: number): Paint {
  return { kind: "color", color: stop.color, alpha: stop.alpha * opacity };
}

function gradientPaint(element: XMLElement, opacity: number, box: Box | undefined,
  viewport: Box, references: References): Paint | undefined {
  const chain = gradientChain(element, references);
  const attribute = (name: string) => chain.map(item => item.attributes.get(name)).find(value => value !== undefined);
  const spread = attribute("spreadMethod") ?? "pad";
  if (spread !== "pad") unsupported(`spreadMethod="${spread}"`);
  const units = attribute("gradientUnits") ?? "objectBoundingBox";
  if (units !== "objectBoundingBox" && units !== "userSpaceOnUse") invalid(`gradientUnits incorrecto: "${units}".`);
  const boxUnits = units === "objectBoundingBox";
  const stops = readStops(chain, references);
  if (!stops.length) return undefined;
  if (boxUnits && !(box && box.width > 0 && box.height > 0)) return undefined;
  if (stops.length === 1) return solid(stops[0]!, opacity);
  const { fontSize } = references.computed(element).style;
  const diagonal = Math.hypot(viewport.width, viewport.height) / Math.SQRT2;
  const coordinate = (name: string, fallback: string, size: number) => {
    const value = attribute(name) ?? fallback;
    requireFixedValue(value);
    return parseLength(value, name, { percentBase: boxUnits ? 1 : size, fontSize });
  };
  let coords: number[];
  const radial = element.name === "radialGradient";
  if (radial) {
    const cx = coordinate("cx", "50%", viewport.width);
    const cy = coordinate("cy", "50%", viewport.height);
    const r = coordinate("r", "50%", diagonal);
    if (r < 0) invalid("el radio de un degradado no puede ser negativo.");
    if (r === 0) return solid(stops.at(-1)!, opacity);
    let fx = attribute("fx") === undefined ? cx : coordinate("fx", "50%", viewport.width);
    let fy = attribute("fy") === undefined ? cy : coordinate("fy", "50%", viewport.height);
    const fr = Math.min(Math.max(0, coordinate("fr", "0", diagonal)), r);
    const distance = Math.hypot(fx - cx, fy - cy);
    if (distance > r * 0.999) {
      fx = cx + (fx - cx) * r * 0.999 / distance;
      fy = cy + (fy - cy) * r * 0.999 / distance;
    }
    coords = [fx, fy, fr, cx, cy, r];
  } else {
    coords = [coordinate("x1", "0%", viewport.width), coordinate("y1", "0%", viewport.height),
      coordinate("x2", "100%", viewport.width), coordinate("y2", "0%", viewport.height)];
    if (coords[0] === coords[2] && coords[1] === coords[3]) return solid(stops.at(-1)!, opacity);
  }
  const transform = attribute("gradientTransform");
  const unitSpace: Matrix = boxUnits ? [box!.width, 0, 0, box!.height, box!.x, box!.y] : IDENTITY;
  const matrix = transform === undefined ? unitSpace : multiply(unitSpace, parseTransform(transform));
  const gradient: Gradient = { radial, coords, stops };
  return { kind: "gradient", gradient, matrix, alpha: opacity };
}

function resolvePaint(value: string, opacity: number, color: string, box: Box | undefined,
  viewport: Box, references: References): Paint | undefined {
  requireFixedValue(value);
  let text = value;
  const reference = parseReference(value);
  if (reference) {
    const target = references.find(reference.id);
    if (target && GRADIENTS.has(target.name)) return gradientPaint(target, opacity, box, viewport, references);
    if (target) unsupported(`<${target.name}>`);
    if (!reference.fallback) invalid(`no existe el elemento "#${reference.id}".`);
    text = reference.fallback;
  }
  const lower = text.toLowerCase();
  if (lower === "none") return undefined;
  if (lower === "context-fill" || lower === "context-stroke") unsupported(lower);
  const parsed = parseColor(lower === "currentcolor" ? color : text);
  const alpha = parsed.alpha * opacity;
  return alpha > 0 ? { kind: "color", color: parsed.color, alpha } : undefined;
}

export function fillPaint(style: InheritedStyle, box: Box | undefined, viewport: Box,
  references: References): Paint | undefined {
  if (!style.visible) return undefined;
  return resolvePaint(style.fill, style.fillOpacity, style.color, box, viewport, references);
}

export function strokeOf(style: InheritedStyle, box: Box | undefined, viewport: Box,
  references: References): Stroke | undefined {
  if (!style.visible || style.strokeWidth === 0) return undefined;
  const paint = resolvePaint(style.stroke, style.strokeOpacity, style.color, box, viewport, references);
  if (!paint) return undefined;
  const period = style.dashArray.reduce((total, dash) => total + dash, 0);
  return {
    paint, width: style.strokeWidth, cap: style.lineCap, join: style.lineJoin, miterLimit: style.miterLimit,
    dashArray: style.dashArray, dashPhase: period ? ((style.dashOffset % period) + period) % period : 0,
  };
}
