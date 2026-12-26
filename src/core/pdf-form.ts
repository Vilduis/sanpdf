import type { StandardFont } from "../features/text/fonts/standard-fonts.js";
import type { PDFValue } from "./objects.js";

export interface FormGraphicsState {
  readonly alpha: number;
  readonly mask: PDFForm | undefined;
}

export interface PDFForm {
  readonly width: number;
  readonly height: number;
  readonly content: string;
  readonly group: "DeviceRGB" | "DeviceGray" | undefined;
  readonly fonts: ReadonlyMap<StandardFont, string>;
  readonly graphicsStates: ReadonlyMap<string, FormGraphicsState>;
  readonly patterns: ReadonlyMap<string, PDFValue>;
  readonly forms: ReadonlyMap<PDFForm, string>;
}
