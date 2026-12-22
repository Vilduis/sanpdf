import { BLACK } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { DEFAULT_QR_SIZE } from "../../shared/defaults.js";
import { requireString } from "../../shared/validate.js";
import type { TextAlignment } from "../text/layout/text-layout.js";
import type { QRErrorCorrection } from "./qr-encoder.js";

export interface QRCodeNode {
  readonly kind: "qr";
  readonly content: string;
  size: number;
  color: Color;
  errorCorrection: QRErrorCorrection;
  align: TextAlignment;
}

export function createQRCodeNode(content: string): QRCodeNode {
  return {
    kind: "qr", content: requireString(content, "El contenido del código QR"),
    size: DEFAULT_QR_SIZE, color: BLACK, errorCorrection: "M", align: "left",
  };
}
