import { invalid, unsupported } from "./errors.js";
import type { XMLElement } from "./xml.js";

const MAX_RULES = 2000;

const SUPPORTED_PROPERTIES = [
  "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray",
  "stroke-dashoffset", "fill-rule", "clip-rule", "opacity", "fill-opacity", "stroke-opacity", "color", "display",
  "visibility", "transform", "transform-origin", "font-family", "font-size", "font-weight", "font-style",
  "text-anchor", "dominant-baseline", "alignment-baseline", "paint-order", "clip-path", "stop-color", "stop-opacity",
  "overflow",
] as const;

export const NEUTRAL_VALUES: ReadonlyMap<string, readonly string[]> = new Map([
  ["filter", ["none"]], ["mask", ["none"]], ["marker", ["none"]], ["marker-start", ["none"]],
  ["marker-mid", ["none"]], ["marker-end", ["none"]], ["mix-blend-mode", ["normal"]],
  ["letter-spacing", ["normal", "0", "0px"]], ["word-spacing", ["normal", "0", "0px"]],
  ["text-decoration", ["none"]], ["writing-mode", ["horizontal-tb", "lr", "lr-tb"]], ["vector-effect", ["none"]],
  ["baseline-shift", ["baseline", "0"]], ["font-variant", ["normal"]], ["font-stretch", ["normal", "100%"]],
  ["background", ["none", "transparent"]], ["background-color", ["transparent"]], ["animation", ["none"]],
  ["animation-name", ["none"]], ["text-transform", ["none"]], ["color-interpolation", ["auto", "srgb"]],
  ["direction", ["ltr"]], ["transform-box", ["view-box"]], ["translate", ["none"]], ["rotate", ["none"]],
  ["scale", ["none"]], ["text-shadow", ["none"]],
]);

const CSS_ONLY_PROPERTIES: ReadonlySet<string> = new Set([
  "background", "background-color", "animation", "animation-name", "translate", "rotate", "scale", "text-shadow",
]);

const GEOMETRY_PROPERTIES = ["x", "y", "r", "rx", "ry", "cx", "cy", "d", "width", "height"];

const PRESENTATION_ATTRIBUTES = [
  ...SUPPORTED_PROPERTIES,
  ...[...NEUTRAL_VALUES.keys()].filter(name => !CSS_ONLY_PROPERTIES.has(name)),
];

const VISUAL_PROPERTIES: ReadonlySet<string> = new Set([
  ...SUPPORTED_PROPERTIES, ...NEUTRAL_VALUES.keys(), ...GEOMETRY_PROPERTIES, "font",
]);

const INTERACTION_PSEUDO = /:(?:hover|focus|focus-visible|focus-within|active|visited)(?![\w-])|::selection/;
const SIMPLE_SELECTOR = /^(\*|[A-Za-z_][\w-]*)?((?:[.#]-?[A-Za-z_\u0080-\uffff][\w\u0080-\uffff-]*)*)$/;

interface Declaration {
  readonly name: string;
  readonly value: string;
  readonly important: boolean;
}

interface Rule {
  readonly type: string | undefined;
  readonly ids: readonly string[];
  readonly classes: readonly string[];
  readonly specificity: number;
  readonly declarations: readonly Declaration[];
}

export type StyleSheet = readonly Rule[];

function splitDeclarations(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (char === ";" && depth <= 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

function parseDeclarations(text: string): Declaration[] {
  const declarations: Declaration[] = [];
  for (const part of splitDeclarations(text)) {
    const colon = part.indexOf(":");
    if (colon < 0) continue;
    const name = part.slice(0, colon).trim().toLowerCase();
    let value = part.slice(colon + 1).trim();
    const bang = value.lastIndexOf("!");
    const important = bang >= 0 && value.slice(bang + 1).trim().toLowerCase() === "important";
    if (important) value = value.slice(0, bang).trim();
    if (name && value) declarations.push({ name, value, important });
  }
  return declarations;
}

function removeComments(text: string): string {
  const pieces = text.replaceAll("<!--", " ").replaceAll("-->", " ").split("/*");
  return pieces.map((piece, index) => {
    if (index === 0) return piece;
    const end = piece.indexOf("*/");
    return end < 0 ? "" : piece.slice(end + 2);
  }).join(" ");
}

function hasVisualDeclaration(block: string): boolean {
  return block.split(/[{}]/).some(part => parseDeclarations(part).some(({ name }) => VISUAL_PROPERTIES.has(name)));
}

function closingBrace(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) return i;
  }
  return invalid("la hoja de estilos tiene una llave sin cerrar.");
}

function parseSelector(selector: string, declarations: readonly Declaration[]): Rule | undefined {
  if (INTERACTION_PSEUDO.test(selector)) return undefined;
  const found = SIMPLE_SELECTOR.exec(selector);
  if (!found) {
    if (declarations.some(({ name }) => VISUAL_PROPERTIES.has(name))) unsupported(`el selector CSS «${selector}»`);
    return undefined;
  }
  const type = found[1] === "*" ? undefined : found[1];
  const parts = found[2]!.match(/[.#][^.#]+/g) ?? [];
  const ids = parts.filter(part => part.startsWith("#")).map(part => part.slice(1));
  const classes = parts.filter(part => part.startsWith(".")).map(part => part.slice(1));
  const specificity = ids.length * 1_000_000 + classes.length * 1000 + (type ? 1 : 0);
  return { type, ids, classes, specificity, declarations };
}

export function parseStyleSheet(source: string): StyleSheet {
  const text = removeComments(source);
  const rules: Rule[] = [];
  let position = 0;
  while (position < text.length) {
    const open = text.indexOf("{", position);
    let prelude = text.slice(position, open < 0 ? text.length : open).trim();
    while (prelude.startsWith("@")) {
      if (prelude.startsWith("@import")) unsupported("@import");
      const end = prelude.indexOf(";");
      if (end < 0) break;
      prelude = prelude.slice(end + 1).trim();
    }
    if (open < 0) break;
    const close = closingBrace(text, open);
    const block = text.slice(open + 1, close);
    position = close + 1;
    if (prelude.startsWith("@")) {
      if (/^@(?:media|supports|container|layer)\b/.test(prelude) && hasVisualDeclaration(block)) {
        unsupported(prelude.split(/[\s(]/)[0]!);
      }
      continue;
    }
    const declarations = parseDeclarations(block);
    for (const selector of prelude.split(",")) {
      const rule = parseSelector(selector.trim(), declarations);
      if (rule) rules.push(rule);
    }
    if (rules.length > MAX_RULES) invalid(`la hoja de estilos tiene más de ${MAX_RULES} reglas.`);
  }
  return rules.sort((a, b) => a.specificity - b.specificity);
}

function matches(rule: Rule, element: XMLElement, classes: ReadonlySet<string>): boolean {
  return (rule.type === undefined || rule.type === element.name)
    && rule.ids.every(id => element.attributes.get("id") === id)
    && rule.classes.every(name => classes.has(name));
}

export function cascade(element: XMLElement, sheet: StyleSheet): ReadonlyMap<string, string> {
  const declared = new Map<string, string>();
  for (const name of PRESENTATION_ATTRIBUTES) {
    const value = element.attributes.get(name)?.trim();
    if (value) declared.set(name, value);
  }
  const classes = new Set(element.attributes.get("class")?.split(/\s+/).filter(Boolean));
  const fromSheet = sheet.filter(rule => matches(rule, element, classes)).flatMap(rule => rule.declarations);
  const inline = parseDeclarations(removeComments(element.attributes.get("style") ?? ""));
  const isRoot = element.parent === undefined;
  const layers = [
    fromSheet.filter(item => !item.important), inline.filter(item => !item.important),
    fromSheet.filter(item => item.important), inline.filter(item => item.important),
  ];
  for (const { name, value } of layers.flat()) {
    if (isRoot && (name === "width" || name === "height" || name === "overflow")) continue;
    if (GEOMETRY_PROPERTIES.includes(name)) unsupported(`la propiedad CSS ${name}`);
    if (name === "font") expandFont(value, declared);
    else if (VISUAL_PROPERTIES.has(name)) declared.set(name, value);
  }
  return declared;
}

function expandFont(value: string, declared: Map<string, string>): void {
  const words = value.trim().split(/\s+/);
  const size = /^(?:\d|\.\d)[\d.]*(?:[a-z]+|%)(?:\/.*)?$|^(?:x{0,2}-)?(?:small|large)\b|^medium\b|^var\(/i;
  const sizeAt = words.findIndex(word => size.test(word));
  if (sizeAt < 0 || sizeAt === words.length - 1) unsupported(`la propiedad CSS font: ${value}`);
  declared.set("font-style", "normal");
  declared.set("font-weight", "normal");
  for (const word of words.slice(0, sizeAt)) {
    const lower = word.toLowerCase();
    if (lower === "italic" || lower === "oblique") declared.set("font-style", lower);
    else if (/^(?:bold|bolder|lighter|[1-9]00)$/.test(lower)) declared.set("font-weight", lower);
    else if (lower !== "normal") unsupported(`la propiedad CSS font: ${value}`);
  }
  declared.set("font-size", words[sizeAt]!.split("/")[0]!);
  declared.set("font-family", words.slice(sizeAt + 1).join(" "));
}
