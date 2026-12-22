import type { RGBColor } from "../../../shared/color.js";
import { encodeWinAnsi } from "../fonts/win-ansi.js";
import { measureText, resolveFont } from "../fonts/measure-text.js";
import type { StandardFont } from "../fonts/standard-fonts.js";
import { fontMetrics } from "../fonts/font-metrics.js";
import { finite, positive } from "../../../shared/numbers.js";
import { validateAlignment } from "./alignment.js";
import type { TextAlignment } from "./text-layout.js";

/** @internal Fragmento de un párrafo con fuente, color y enlace propios. Todos comparten tamaño. */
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
  /** Relativo al borde izquierdo del bloque. */
  readonly x: number;
  readonly width: number;
}

interface RichLine {
  readonly segments: readonly RunSegment[];
  /** Inicio de la línea tras aplicar la alineación, relativo al borde izquierdo del bloque. */
  readonly x: number;
  readonly width: number;
  /** Línea base relativa al borde superior del bloque. */
  readonly baseline: number;
}

export interface RichLayout {
  readonly lines: readonly RichLine[];
  readonly width: number;
  readonly height: number;
  readonly lineHeight: number;
  readonly ascent: number;
  readonly descent: number;
  readonly size: number;
}

interface RichLayoutOptions {
  readonly width: number;
  readonly size: number;
  /** Fuente del párrafo: define la altura mínima aunque ningún fragmento la use. */
  readonly font: StandardFont;
  readonly lineHeight?: number;
  readonly align?: TextAlignment;
}

interface Glyph { readonly char: string; readonly run: number; readonly units: number; }

const TAB_SPACES = 4;

/**
 * Distribuye fragmentos con estilos distintos en líneas. Respeta saltos explícitos y espacios,
 * descarta los espacios de los saltos automáticos y divide palabras que exceden el ancho.
 */
export function layoutRuns(runs: readonly TextRun[], options: RichLayoutOptions): RichLayout {
  const width = positive(options.width, "El ancho del texto");
  const { size } = resolveFont({ font: options.font, size: options.size });
  const fonts = new Set<StandardFont>([options.font]);
  for (const run of runs) if (run.text) { resolveFont({ font: run.font, size }); fonts.add(run.font); }
  const metrics = [...fonts].map(font => measureText("", { font, size }));
  const ascent = Math.max(...metrics.map(m => m.ascent));
  const descent = Math.max(...metrics.map(m => m.descent));
  const leftOverhang = Math.max(...metrics.map(m => m.leftOverhang));
  const rightOverhang = Math.max(...metrics.map(m => m.rightOverhang));
  const lineHeight = positive(options.lineHeight ?? size * 1.25, "El interlineado");
  if (lineHeight < ascent + descent) throw new RangeError("El interlineado es menor que la altura de la fuente (acentos y descendentes).");
  const align = validateAlignment(options.align ?? "left");
  const available = width - leftOverhang - rightOverhang;
  if (available <= 0) throw new RangeError("El ancho es insuficiente para la fuente.");
  const scale = size / 1000;
  const fits = (units: number) => units * scale <= available + 1e-8;

  const paragraphs = toParagraphs(runs);
  const lines = paragraphs.flatMap(paragraph => breakLines(paragraph, fits));

  const height = lines.length ? ascent + descent + (lines.length - 1) * lineHeight : 0;
  finite(height, "La altura del texto");
  return {
    lines: lines.map((glyphs, index) => {
      const total = glyphs.reduce((sum, glyph) => sum + glyph.units, 0);
      const advance = total * scale;
      const x = leftOverhang + (align === "center" ? (available - advance) / 2 : align === "right" ? available - advance : 0);
      const segments: RunSegment[] = [];
      let before = 0;
      for (let i = 0; i < glyphs.length;) {
        const run = glyphs[i]!.run;
        let text = "";
        let segmentUnits = 0;
        for (; i < glyphs.length && glyphs[i]!.run === run; i++) { text += glyphs[i]!.char; segmentUnits += glyphs[i]!.units; }
        const { font, color, link } = runs[run]!;
        segments.push({ text, font, color, link, x: x + before * scale, width: segmentUnits * scale });
        before += segmentUnits;
      }
      return { segments, x, width: advance, baseline: ascent + index * lineHeight };
    }),
    width, height, lineHeight, ascent, descent, size,
  };
}

function toParagraphs(runs: readonly TextRun[]): Glyph[][] {
  const normalized = runs.map(run => run.text.normalize("NFC").replace(/\r\n?/g, "\n").replaceAll("\t", " ".repeat(TAB_SPACES)));
  const paragraphs: Glyph[][] = normalized.join("") === "" ? [] : [[]];
  normalized.forEach((text, index) => {
    const widths = fontMetrics[runs[index]!.font].widths;
    text.split("\n").forEach((rawPiece, pieceIndex) => {
      if (pieceIndex > 0) paragraphs.push([]);
      const paragraph = paragraphs.at(-1) ?? [];
      const piece = pieceIndex === 0 ? joinCombining(paragraph, rawPiece, runs) : rawPiece;
      const bytes = encodeWinAnsi(piece);
      [...piece].forEach((char, i) => {
        const units = widths[bytes[i]! - 32];
        if (!units) throw new Error(`Falta la métrica de ${runs[index]!.font} para el byte ${bytes[i]}.`);
        paragraph.push({ char, run: index, units });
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
  const font = runs[previous.run]!.font;
  const byte = encodeWinAnsi(composed)[0]!;
  const units = fontMetrics[font].widths[byte - 32];
  if (!units) throw new Error(`Falta la métrica de ${font} para el byte ${byte}.`);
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
      pending.push(...token.glyphs);
      pendingUnits += token.units;
      continue;
    }
    if (fits(units + pendingUnits + token.units)) {
      current.push(...pending, ...token.glyphs);
      units += pendingUnits + token.units;
    } else {
      if (current.length) finishLine();
      if (fits(token.units)) {
        current = [...token.glyphs];
        units = token.units;
      } else {
        for (const glyph of token.glyphs) {
          if (!fits(glyph.units)) throw new RangeError(`El carácter ${glyph.char} no cabe en el ancho disponible.`);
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

interface Token { readonly space: boolean; readonly glyphs: Glyph[]; units: number; }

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
