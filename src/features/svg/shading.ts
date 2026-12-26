import { PDFDictionary, pdfName } from "../../core/objects.js";
import type { PDFValue } from "../../core/objects.js";
import type { Gradient, GradientStop } from "./scene.js";
import type { Matrix } from "./transforms.js";

const MIN_STEP = 1e-5;

function distinctStops(stops: readonly GradientStop[]): GradientStop[] {
  const all = [{ ...stops[0]!, offset: 0 }, ...stops, { ...stops.at(-1)!, offset: 1 }];
  const offsets: number[] = [];
  for (const [index, stop] of all.entries()) {
    offsets.push(index ? Math.max(stop.offset, offsets[index - 1]! + MIN_STEP) : 0);
  }
  for (let index = offsets.length - 1, limit = 1; index > 0; index--, limit -= MIN_STEP) {
    offsets[index] = Math.min(offsets[index]!, limit);
  }
  return all.map((stop, index) => ({ ...stop, offset: offsets[index]! }));
}

function interpolation(stops: readonly GradientStop[], values: (stop: GradientStop) => number[]): PDFValue {
  const distinct = distinctStops(stops);
  const functions = distinct.slice(1).map((stop, index) => new PDFDictionary({
    FunctionType: 2, Domain: [0, 1], C0: values(distinct[index]!), C1: values(stop), N: 1,
  }));
  return new PDFDictionary({
    FunctionType: 3, Domain: [0, 1], Functions: functions,
    Bounds: distinct.slice(1, -1).map(stop => stop.offset), Encode: functions.flatMap(() => [0, 1]),
  });
}

function shadingPattern({ radial, coords, stops }: Gradient, matrix: Matrix, colorSpace: string,
  values: (stop: GradientStop) => number[]): PDFValue {
  return new PDFDictionary({
    Type: pdfName("Pattern"), PatternType: 2, Matrix: [...matrix],
    Shading: new PDFDictionary({
      ShadingType: radial ? 3 : 2, ColorSpace: pdfName(colorSpace), Coords: [...coords],
      Function: interpolation(stops, values), Extend: [true, true],
    }),
  });
}

export function colorPattern(gradient: Gradient, matrix: Matrix): PDFValue {
  return shadingPattern(gradient, matrix, "DeviceRGB", ({ color }) => [color.r, color.g, color.b]);
}

export function alphaPattern(gradient: Gradient, matrix: Matrix): PDFValue {
  return shadingPattern(gradient, matrix, "DeviceGray", ({ alpha }) => [alpha]);
}
