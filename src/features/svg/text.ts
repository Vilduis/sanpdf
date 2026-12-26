import { StandardFonts } from "../text/fonts/standard-fonts.js";
import type { StandardFont } from "../text/fonts/standard-fonts.js";
import { glyphUnits, unitsToPoints } from "../text/fonts/measure-text.js";
import { encodeWinAnsi } from "../text/fonts/win-ansi.js";
import { unsupported } from "./errors.js";
import { parseLength, splitList } from "./lengths.js";
import { fillPaint, strokeOf } from "./paint.js";
import type { References } from "./paint.js";
import { boundingBox } from "./paths.js";
import type { Box } from "./paths.js";
import type { TextRun } from "./scene.js";
import type { FontFamily, InheritedStyle } from "./style.js";
import { DESCRIPTIVE_ELEMENTS } from "./xml.js";
import type { XMLElement } from "./xml.js";

const FONTS: Readonly<Record<FontFamily, readonly [StandardFont, StandardFont, StandardFont, StandardFont]>> = {
  Helvetica: [StandardFonts.Helvetica, StandardFonts.HelveticaBold,
    StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  Times: [StandardFonts.TimesRoman, StandardFonts.TimesBold, StandardFonts.TimesItalic, StandardFonts.TimesBoldItalic],
  Courier: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};

const BROWSER_METRICS: Readonly<Record<FontFamily, { ascent: number; descent: number; xHeight: number }>> = {
  Helvetica: { ascent: 0.905, descent: 0.212, xHeight: 0.519 },
  Times: { ascent: 0.891, descent: 0.216, xHeight: 0.448 },
  Courier: { ascent: 0.833, descent: 0.3, xHeight: 0.423 },
};

interface Positions {
  readonly x: readonly number[];
  readonly y: readonly number[];
  readonly dx: readonly number[];
  readonly dy: readonly number[];
  used: number;
}

interface CharacterStyle {
  readonly style: InheritedStyle;
  readonly opacity: number;
  readonly alignment: string | undefined;
}

interface Character {
  readonly value: string;
  readonly look: CharacterStyle;
  readonly positions: readonly Positions[];
}

interface Span {
  readonly look: CharacterStyle;
  readonly x: number | undefined;
  readonly y: number | undefined;
  readonly dx: number;
  readonly dy: number;
  text: string;
}

interface PlacedSpan {
  readonly look: CharacterStyle;
  readonly bytes: Uint8Array;
  readonly font: StandardFont;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

function readPositions(element: XMLElement, style: InheritedStyle, viewport: Box): Positions {
  const read = (name: string, percentBase: number) => splitList(element.attributes.get(name) ?? "")
    .map(value => parseLength(value, name, { percentBase, fontSize: style.fontSize }));
  for (const name of ["rotate", "textLength"]) {
    if (element.attributes.get(name)?.trim()) unsupported(`el atributo ${name} en un texto`);
  }
  return {
    x: read("x", viewport.width), y: read("y", viewport.height),
    dx: read("dx", viewport.width), dy: read("dy", viewport.height), used: 0,
  };
}

function collect(element: XMLElement, look: CharacterStyle, positions: readonly Positions[],
  viewport: Box, references: References, characters: Character[]): void {
  const chain = [...positions, readPositions(element, look.style, viewport)];
  for (const child of element.children) {
    if (typeof child === "string") {
      references.charge(child.length);
      for (const value of child.normalize("NFC")) characters.push({ value, look, positions: chain });
      continue;
    }
    if (DESCRIPTIVE_ELEMENTS.has(child.name)) continue;
    if (child.name !== "tspan" && child.name !== "a") unsupported(`<${child.name}>`);
    references.charge(1);
    const { style, own } = references.computed(child, look.style);
    if (!own.display) continue;
    if (own.clipPath !== undefined) unsupported("clip-path en un <tspan>");
    collect(child, { style, opacity: look.opacity * own.opacity, alignment: own.alignmentBaseline },
      chain, viewport, references, characters);
  }
}

function collapseSpaces(characters: readonly Character[]): Character[] {
  const result: Character[] = [];
  let pendingSpace = true;
  for (const character of characters) {
    const value = /[\t\n\r]/.test(character.value) ? " " : character.value;
    const preserve = character.look.style.preserveSpace;
    if (value === " " && !preserve && pendingSpace) continue;
    pendingSpace = value === " " && !preserve;
    result.push({ ...character, value });
  }
  const last = result.at(-1);
  if (last && last.value === " " && !last.look.style.preserveSpace) result.pop();
  return result;
}

function toSpans(characters: readonly Character[]): Span[] {
  const spans: Span[] = [];
  for (const { value, look, positions } of characters) {
    let x: number | undefined;
    let y: number | undefined;
    let dx = 0;
    let dy = 0;
    for (const list of positions) {
      const index = list.used++;
      x = list.x[index] ?? x;
      y = list.y[index] ?? y;
      dx = list.dx[index] ?? dx;
      dy = list.dy[index] ?? dy;
    }
    const previous = spans.at(-1);
    if (previous && previous.look === look && x === undefined && y === undefined && !dx && !dy) previous.text += value;
    else spans.push({ look, x, y, dx, dy, text: value });
  }
  return spans;
}

function baselineShift({ style, alignment }: CharacterStyle): number {
  const { ascent, descent, xHeight } = BROWSER_METRICS[style.family];
  const own = alignment === undefined || alignment === "auto" || alignment === "baseline" ? undefined : alignment;
  const baseline = own ?? style.dominantBaseline;
  switch (baseline) {
    case "auto": case "alphabetic": case "baseline": case "use-script": case "no-change": case "reset-size": return 0;
    case "middle": return xHeight / 2 * style.fontSize;
    case "central": return (ascent - descent) / 2 * style.fontSize;
    case "hanging": return ascent * 0.8 * style.fontSize;
    case "mathematical": return ascent / 2 * style.fontSize;
    case "text-before-edge": case "text-top": case "before-edge": return ascent * style.fontSize;
    case "text-after-edge": case "text-bottom": case "after-edge": case "ideographic": return -descent * style.fontSize;
    default: return unsupported(`dominant-baseline="${baseline}"`);
  }
}

function measureSpan(span: Span): Pick<PlacedSpan, "bytes" | "font" | "width"> {
  const { family, bold, italic, fontSize } = span.look.style;
  const font = FONTS[family][(bold ? 1 : 0) + (italic ? 2 : 0)]!;
  const bytes = encodeWinAnsi(span.text);
  let units = 0;
  for (const byte of bytes) units += glyphUnits(font, byte);
  return { bytes, font, width: unitsToPoints(units, fontSize) };
}

function place(spans: readonly Span[]): PlacedSpan[] {
  const chunks: Span[][] = [];
  for (const span of spans) {
    if (!chunks.length || span.x !== undefined || span.y !== undefined) chunks.push([span]);
    else chunks.at(-1)!.push(span);
  }
  const placed: PlacedSpan[] = [];
  let penX = 0;
  let penY = 0;
  for (const chunk of chunks) {
    const measured = chunk.map(measureSpan);
    const length = measured.reduce((total, item, index) => total + item.width + (index ? chunk[index]!.dx : 0), 0);
    const first = chunk[0]!;
    const anchor = first.look.style.textAnchor;
    penX = (first.x ?? penX) - (anchor === "middle" ? length / 2 : anchor === "end" ? length : 0);
    penY = first.y ?? penY;
    chunk.forEach((span, index) => {
      const item = measured[index]!;
      penX += span.dx;
      penY += span.dy;
      placed.push({ look: span.look, ...item, x: penX, y: penY + baselineShift(span.look) });
      penX += item.width;
    });
  }
  return placed;
}

export function layoutSVGText(element: XMLElement, look: InheritedStyle, alignment: string | undefined,
  viewport: Box, references: References): { readonly runs: readonly TextRun[]; readonly box: Box | undefined } {
  const characters: Character[] = [];
  collect(element, { style: look, opacity: 1, alignment }, [], viewport, references, characters);
  const placed = place(toSpans(collapseSpaces(characters)));
  const box = boundingBox(placed.flatMap(({ x, y, width, look: { style } }): [number, number][] => {
    const { ascent, descent } = BROWSER_METRICS[style.family];
    return [[x, y - ascent * style.fontSize], [x + width, y + descent * style.fontSize]];
  }));
  const runs = placed.filter(span => span.look.style.fontSize > 0).map((span): TextRun => {
    const { style, opacity } = span.look;
    return {
      x: span.x, y: span.y, bytes: span.bytes, font: span.font, size: style.fontSize, opacity,
      fill: fillPaint(style, box, viewport, references), stroke: strokeOf(style, box, viewport, references),
      strokeFirst: style.strokeFirst,
    };
  });
  return { runs, box };
}
