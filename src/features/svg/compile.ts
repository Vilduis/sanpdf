import type { Size } from "../../shared/fitted-size.js";
import { pdfNumber } from "../../shared/numbers.js";
import { Canvas } from "./canvas.js";
import { buildScene } from "./convert.js";
import { drawNode } from "./draw.js";
import { invalid, requireFixedValue } from "./errors.js";
import { parseLength } from "./lengths.js";
import type { SVGDrawing } from "./svg.model.js";
import { parseViewBox } from "./transforms.js";
import { parseXML } from "./xml.js";
import type { XMLElement } from "./xml.js";

const POINTS_PER_PIXEL = 0.75;
const MIN_SIZE = 0.001;
const MAX_SIZE = 1_000_000;

function naturalSize(root: XMLElement): Size {
  const read = (name: string): number | undefined => {
    const value = root.attributes.get(name)?.trim();
    if (value === undefined || value === "" || value === "auto" || value.endsWith("%")) return undefined;
    requireFixedValue(value);
    const size = parseLength(value, name, { percentBase: 0, fontSize: 16 });
    return size > 0 ? size : invalid(`${name} debe ser mayor que cero: "${value}".`);
  };
  let width = read("width");
  let height = read("height");
  if (width === undefined || height === undefined) {
    const viewBox = root.attributes.get("viewBox");
    if (viewBox === undefined) invalid("no tiene tamaño. Añade viewBox o width y height.");
    const box = parseViewBox(viewBox);
    if (width === undefined) {
      width = height === undefined ? box.width : height * box.width / box.height;
    }
    height ??= width * box.height / box.width;
  }
  if (![width, height].every(side => side >= MIN_SIZE && side <= MAX_SIZE)) invalid("tiene un tamaño fuera de rango.");
  return { width, height };
}

export function compileSVG(content: string): SVGDrawing {
  const root = parseXML(content);
  const { width, height } = naturalSize(root);
  const scene = buildScene(root, { x: 0, y: 0, width, height });
  const canvas = new Canvas(Number(pdfNumber(width)), Number(pdfNumber(height)));
  drawNode(canvas, scene, [1, 0, 0, -1, 0, height], 1);
  return { width: width * POINTS_PER_PIXEL, height: height * POINTS_PER_PIXEL, form: canvas.toForm() };
}
