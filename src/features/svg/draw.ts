import type { PDFForm } from "../../core/pdf-form.js";
import { assertNever } from "../../shared/assert.js";
import { colorOperator } from "../../shared/color.js";
import { toHex } from "../../shared/encoding.js";
import { pdfNumber } from "../../shared/numbers.js";
import type { Canvas } from "./canvas.js";
import { pathOperators } from "./paths.js";
import type { Clip, ClipShape, Paint, SceneNode, ShapeNode, Stroke, TextRun } from "./scene.js";
import { alphaPattern, colorPattern } from "./shading.js";
import { isDegenerate, multiply } from "./transforms.js";
import type { Matrix } from "./transforms.js";

interface Prepared {
  readonly state: string | undefined;
  readonly color: string;
}

function concat(matrix: Matrix): string {
  return `${matrix.map(pdfNumber).join(" ")} cm`;
}

function fullArea(canvas: Canvas): string {
  return `0 0 ${pdfNumber(canvas.width)} ${pdfNumber(canvas.height)} re`;
}

function prepare(canvas: Canvas, paint: Paint, matrix: Matrix, opacity: number, stroking: boolean): Prepared {
  let alpha = paint.alpha * opacity;
  let mask: PDFForm | undefined;
  let color: string;
  if (paint.kind === "color") color = colorOperator(paint.color, stroking);
  else {
    const { gradient } = paint;
    const patternMatrix = multiply(matrix, paint.matrix);
    const [first] = gradient.stops;
    if (gradient.stops.every(stop => stop.alpha === first!.alpha)) alpha *= first!.alpha;
    else {
      const gray = canvas.child();
      const name = gray.pattern(alphaPattern(gradient, patternMatrix));
      gray.add("q", "/Pattern cs", `/${name} scn`, fullArea(gray), "f", "Q");
      mask = gray.toForm("DeviceGray");
    }
    const name = canvas.pattern(colorPattern(gradient, patternMatrix));
    color = stroking ? `/Pattern CS\n/${name} SCN` : `/Pattern cs\n/${name} scn`;
  }
  const state = alpha < 1 || mask ? canvas.state(alpha, mask) : undefined;
  return { state, color };
}

function openState(canvas: Canvas, { state }: Prepared): void {
  canvas.add("q");
  if (state !== undefined) canvas.add(`/${state} gs`);
}

function strokeSettings({ width, cap, join, miterLimit, dashArray, dashPhase }: Stroke): string {
  const settings = [`${pdfNumber(width)} w`, `${cap} J`, `${join} j`];
  if (join === 0) settings.push(`${pdfNumber(miterLimit)} M`);
  if (dashArray.length) settings.push(`[${dashArray.map(pdfNumber).join(" ")}] ${pdfNumber(dashPhase)} d`);
  return settings.join("\n");
}

function isOpaque(paint: Paint, opacity: number): boolean {
  return paint.kind === "color" && paint.alpha * opacity >= 1;
}

function drawShape(canvas: Canvas, node: ShapeNode, matrix: Matrix, opacity: number): void {
  const { fill, stroke, evenOdd } = node;
  if (!fill && !stroke) return;
  const path = pathOperators(node.path);
  const star = evenOdd ? "*" : "";
  if (fill && stroke && !node.strokeFirst && isOpaque(fill, opacity) && isOpaque(stroke.paint, opacity)) {
    const inside = prepare(canvas, fill, matrix, opacity, false);
    const outline = prepare(canvas, stroke.paint, matrix, opacity, true);
    canvas.add("q", concat(matrix), inside.color, outline.color, strokeSettings(stroke), path, `B${star}`, "Q");
    return;
  }
  const paintFill = () => {
    if (!fill) return;
    const prepared = prepare(canvas, fill, matrix, opacity, false);
    openState(canvas, prepared);
    canvas.add(concat(matrix), prepared.color, path, `f${star}`, "Q");
  };
  const paintStroke = () => {
    if (!stroke) return;
    const prepared = prepare(canvas, stroke.paint, matrix, opacity, true);
    openState(canvas, prepared);
    canvas.add(concat(matrix), prepared.color, strokeSettings(stroke), path, "S", "Q");
  };
  if (node.strokeFirst) { paintStroke(); paintFill(); } else { paintFill(); paintStroke(); }
}

function textObject(canvas: Canvas, run: TextRun, mode: number): string {
  return ["BT", `/${canvas.font(run.font)} ${pdfNumber(run.size)} Tf`, `${mode} Tr`,
    `1 0 0 -1 ${pdfNumber(run.x)} ${pdfNumber(run.y)} Tm`, `<${toHex(run.bytes)}> Tj`, "ET"].join("\n");
}

function outlineMask(canvas: Canvas, run: TextRun, stroke: Stroke, matrix: Matrix): PDFForm {
  const mask = canvas.child();
  mask.add("q", concat(matrix), "1 G", strokeSettings(stroke), textObject(mask, run, 1), "Q");
  return mask.toForm("DeviceGray");
}

function paintMaskedOutline(canvas: Canvas, run: TextRun, stroke: Stroke, matrix: Matrix, opacity: number): void {
  const area = canvas.child();
  const prepared = prepare(area, stroke.paint, matrix, opacity, false);
  openState(area, prepared);
  area.add(prepared.color, fullArea(area), "f", "Q");
  const state = canvas.state(1, outlineMask(canvas, run, stroke, matrix));
  canvas.add("q", `/${state} gs`, `/${canvas.draw(area.toForm("DeviceRGB"))} Do`, "Q");
}

function drawRun(canvas: Canvas, run: TextRun, matrix: Matrix, inherited: number): void {
  const { fill, stroke } = run;
  const opacity = inherited * run.opacity;
  if (!run.bytes.length || (!fill && !stroke)) return;
  if (fill && stroke && !run.strokeFirst && isOpaque(fill, opacity) && isOpaque(stroke.paint, opacity)) {
    const inside = prepare(canvas, fill, matrix, opacity, false);
    const outline = prepare(canvas, stroke.paint, matrix, opacity, true);
    canvas.add("q", concat(matrix), inside.color, outline.color, strokeSettings(stroke), textObject(canvas, run, 2), "Q");
    return;
  }
  const paintFill = () => {
    if (!fill) return;
    const prepared = prepare(canvas, fill, matrix, opacity, false);
    openState(canvas, prepared);
    canvas.add(concat(matrix), prepared.color, textObject(canvas, run, 0), "Q");
  };
  const paintStroke = () => {
    if (!stroke) return;
    if (fill) return paintMaskedOutline(canvas, run, stroke, matrix, opacity);
    const prepared = prepare(canvas, stroke.paint, matrix, opacity, true);
    openState(canvas, prepared);
    canvas.add(concat(matrix), prepared.color, strokeSettings(stroke), textObject(canvas, run, 1), "Q");
  };
  if (run.strokeFirst) { paintStroke(); paintFill(); } else { paintFill(); paintStroke(); }
}

function paintCount(node: SceneNode): number {
  switch (node.kind) {
    case "shape": return (node.fill ? 1 : 0) + (node.stroke ? 1 : 0);
    case "text": return node.runs.reduce((total, run) => total + (run.fill ? 1 : 0) + (run.stroke ? 1 : 0), 0);
    case "group": {
      let total = 0;
      for (let i = 0; i < node.children.length && total < 2; i++) total += paintCount(node.children[i]!);
      return total;
    }
    default: return assertNever(node, "Elemento SVG desconocido");
  }
}

function clipMask(canvas: Canvas, shapes: readonly ClipShape[], matrix: Matrix): PDFForm {
  const mask = canvas.child();
  for (const shape of shapes) {
    const placed = multiply(matrix, shape.matrix);
    if (isDegenerate(placed)) continue;
    if (shape.kind === "path") {
      mask.add("q", "1 g", concat(placed), pathOperators(shape.path), shape.evenOdd ? "f*" : "f", "Q");
    } else {
      for (const run of shape.runs) mask.add("q", "1 g", concat(placed), textObject(mask, run, 0), "Q");
    }
  }
  return mask.toForm("DeviceGray");
}

function clipped(canvas: Canvas, clip: Clip | undefined, matrix: Matrix, content: (target: Canvas) => void): void {
  if (!clip) return content(canvas);
  const placed = multiply(matrix, clip.matrix);
  if (!clip.shapes.length || isDegenerate(placed)) return;
  const inner = (target: Canvas) => clipped(target, clip.clip, matrix, content);
  const [shape] = clip.shapes;
  if (clip.shapes.length === 1 && shape!.kind === "path") {
    const outline = multiply(placed, shape!.matrix);
    if (isDegenerate(outline)) return;
    canvas.add("q", pathOperators(shape!.path, outline), shape!.evenOdd ? "W* n" : "W n");
    inner(canvas);
    canvas.add("Q");
    return;
  }
  const group = canvas.child();
  inner(group);
  const state = canvas.state(1, clipMask(canvas, clip.shapes, placed));
  canvas.add("q", `/${state} gs`, `/${canvas.draw(group.toForm("DeviceRGB"))} Do`, "Q");
}

function drawContent(canvas: Canvas, node: SceneNode, matrix: Matrix, opacity: number): void {
  switch (node.kind) {
    case "shape": return drawShape(canvas, node, matrix, opacity);
    case "text":
      for (const run of node.runs) drawRun(canvas, run, matrix, opacity);
      return;
    case "group":
      for (const child of node.children) drawNode(canvas, child, matrix, opacity);
      return;
    default: return assertNever(node, "Elemento SVG desconocido");
  }
}

export function drawNode(canvas: Canvas, node: SceneNode, parent: Matrix, inherited: number): void {
  const matrix = multiply(parent, node.transform);
  if (isDegenerate(matrix) || node.opacity === 0) return;
  clipped(canvas, node.clip, matrix, target => {
    if (node.opacity === 1 || paintCount(node) < 2) {
      drawContent(target, node, matrix, inherited * node.opacity);
      return;
    }
    const group = target.child();
    drawContent(group, node, matrix, 1);
    const alpha = inherited * node.opacity;
    const state = target.state(alpha);
    target.add("q", `/${state} gs`, `/${target.draw(group.toForm("DeviceRGB"))} Do`, "Q");
  });
}
