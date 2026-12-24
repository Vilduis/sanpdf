import { appendAll } from "../../../shared/append-all.js";
import type { RGBColor } from "../../../shared/color.js";
import { DEFAULT_LINE_HEIGHT_FACTOR } from "../../../shared/defaults.js";
import { finite, fitsWithin, positive } from "../../../shared/numbers.js";
import { encodeWinAnsi } from "../fonts/win-ansi.js";
import { glyphUnits, measureText, resolveFont, unitsToPoints } from "../fonts/measure-text.js";
import type { StandardFont } from "../fonts/standard-fonts.js";
import { alignOffset, validateAlignment } from "./alignment.js";
import type { TextAlignment } from "./text-layout.js";

export interface TextRun {
  readonly text: string;
  readonly font: StandardFont;
  readonly color: RGBColor;
  readonly link: string | undefined;
}

interface RunSegment {
  readonly text: string;
  readonly font: StandardFont;
  readonly color: RGBColor;
  readonly link: string | undefined;
  readonly x: number;
  readonly width: number;
}

interface RichLine {
  readonly segments: readonly RunSegment[];
  readonly x: number;
  readonly baseline: number;
}

export interface RichLayout {
  readonly lines: readonly RichLine[];
  readonly height: number;
  readonly lineHeight: number;
  readonly ascent: number;
  readonly descent: number;
  readonly size: number;
}

interface RichLayoutOptions {
  readonly width: number;
  readonly size: number;
  readonly font: StandardFont;
  readonly lineHeight?: number;
  readonly align?: TextAlignment;
}

interface Glyph { readonly char: string; readonly run: number; readonly units: number; }

interface Token { readonly space: boolean; readonly glyphs: Glyph[]; units: number; }

interface LineFrame {
  readonly size: number;
  readonly align: TextAlignment;
  readonly available: number;
  readonly leftOverhang: number;
}

const TAB_SPACES = 4;

function fontExtents(fonts: ReadonlySet<StandardFont>, size: number) {
  const metrics = [...fonts].map(font => measureText("", { font, size }));
  return {
    ascent: Math.max(...metrics.map(m => m.ascent)),
    descent: Math.max(...metrics.map(m => m.descent)),
    leftOverhang: Math.max(...metrics.map(m => m.leftOverhang)),
    rightOverhang: Math.max(...metrics.map(m => m.rightOverhang)),
  };
}

function usedFonts(runs: readonly TextRun[], paragraphFont: StandardFont, size: number): Set<StandardFont> {
  const fonts = new Set<StandardFont>([paragraphFont]);
  for (const run of runs) if (run.text) { resolveFont({ font: run.font, size }); fonts.add(run.font); }
  return fonts;
}

export function layoutRuns(runs: readonly TextRun[], options: RichLayoutOptions): RichLayout {
  const width = positive(options.width, "El ancho del texto");
  const { size } = resolveFont({ font: options.font, size: options.size });
  const { ascent, descent, leftOverhang, rightOverhang } = fontExtents(usedFonts(runs, options.font, size), size);
  const lineHeight = positive(options.lineHeight ?? size * DEFAULT_LINE_HEIGHT_FACTOR, "El interlineado");
  if (lineHeight < ascent + descent) throw new RangeError("El interlineado es menor que la altura de la fuente (acentos y descendentes).");
  const align = validateAlignment(options.align ?? "left");
  const available = width - leftOverhang - rightOverhang;
  if (available <= 0) throw new RangeError("El ancho es insuficiente para la fuente.");
  const fits = (units: number) => fitsWithin(unitsToPoints(units, size), available);
  const lines = toParagraphs(runs).flatMap(paragraph => breakLines(paragraph, fits));
  const height = lines.length ? ascent + descent + (lines.length - 1) * lineHeight : 0;
  finite(height, "La altura del texto");
  const frame: LineFrame = { size, align, available, leftOverhang };
  return {
    lines: lines.map((glyphs, index) => placeLine(glyphs, runs, frame, ascent + index * lineHeight)),
    height, lineHeight, ascent, descent, size,
  };
}

function placeLine(glyphs: readonly Glyph[], runs: readonly TextRun[], frame: LineFrame, baseline: number): RichLine {
  const { size, align, available, leftOverhang } = frame;
  const total = glyphs.reduce((sum, glyph) => sum + glyph.units, 0);
  const x = leftOverhang + alignOffset(align, available, unitsToPoints(total, size));
  const segments: RunSegment[] = [];
  let before = 0;
  for (let i = 0; i < glyphs.length;) {
    const run = glyphs[i]!.run;
    let text = "";
    let segmentUnits = 0;
    for (; i < glyphs.length && glyphs[i]!.run === run; i++) { text += glyphs[i]!.char; segmentUnits += glyphs[i]!.units; }
    const { font, color, link } = runs[run]!;
    segments.push({ text, font, color, link, x: x + unitsToPoints(before, size), width: unitsToPoints(segmentUnits, size) });
    before += segmentUnits;
  }
  return { segments, x, baseline };
}

function toParagraphs(runs: readonly TextRun[]): Glyph[][] {
  const normalized = runs.map(run => run.text.normalize("NFC").replace(/\r\n?/g, "\n").replaceAll("\t", " ".repeat(TAB_SPACES)));
  const paragraphs: Glyph[][] = normalized.join("") === "" ? [] : [[]];
  normalized.forEach((text, index) => {
    const font = runs[index]!.font;
    text.split("\n").forEach((rawPiece, pieceIndex) => {
      if (pieceIndex > 0) paragraphs.push([]);
      const paragraph = paragraphs.at(-1) ?? [];
      const piece = pieceIndex === 0 ? joinCombining(paragraph, rawPiece, runs) : rawPiece;
      const bytes = encodeWinAnsi(piece);
      [...piece].forEach((char, i) => {
        paragraph.push({ char, run: index, units: glyphUnits(font, bytes[i]!) });
      });
    });
  });
  return paragraphs;
}

function joinCombining(paragraph: Glyph[], piece: string, runs: readonly TextRun[]): string {
  const previous = paragraph.at(-1);
  const first = piece.codePointAt(0);
  if (previous === undefined || first === undefined) return piece;
  const char = String.fromCodePoint(first);
  const composed = (previous.char + char).normalize("NFC");
  if ([...composed].length !== 1) return piece;
  const units = glyphUnits(runs[previous.run]!.font, encodeWinAnsi(composed)[0]!);
  paragraph[paragraph.length - 1] = { char: composed, run: previous.run, units };
  return piece.slice(char.length);
}

function breakLines(paragraph: readonly Glyph[], fits: (units: number) => boolean): Glyph[][] {
  const lines: Glyph[][] = [];
  let current: Glyph[] = [];
  let units = 0;
  let pending: Glyph[] = [];
  let pendingUnits = 0;
  const finishLine = (): void => {
    lines.push(current);
    current = [];
    units = 0;
  };
  for (const token of tokenize(paragraph)) {
    if (token.space) {
      appendAll(pending, token.glyphs);
      pendingUnits += token.units;
      continue;
    }
    if (fits(units + pendingUnits + token.units)) {
      appendAll(current, pending);
      appendAll(current, token.glyphs);
      units += pendingUnits + token.units;
    } else {
      if (current.length) finishLine();
      if (fits(token.units)) {
        current = [...token.glyphs];
        units = token.units;
      } else {
        for (const glyph of token.glyphs) {
          if (!fits(glyph.units)) throw new RangeError(`El carácter «${glyph.char}» no cabe en el ancho disponible.`);
          if (current.length && !fits(units + glyph.units)) finishLine();
          current.push(glyph);
          units += glyph.units;
        }
      }
    }
    pending = [];
    pendingUnits = 0;
  }
  for (const glyph of pending) {
    if (!fits(units + glyph.units)) break;
    current.push(glyph);
    units += glyph.units;
  }
  if (current.length || !lines.length) lines.push(current);
  return lines;
}

function tokenize(paragraph: readonly Glyph[]): Token[] {
  const tokens: Token[] = [];
  for (const glyph of paragraph) {
    const space = glyph.char === " ";
    const last = tokens.at(-1);
    if (last !== undefined && last.space === space) {
      last.glyphs.push(glyph);
      last.units += glyph.units;
    } else tokens.push({ space, glyphs: [glyph], units: glyph.units });
  }
  return tokens;
}
