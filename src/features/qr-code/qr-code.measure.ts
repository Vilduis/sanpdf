import type { FlowItem } from "../../composition/engine/types.js";
import { resolveColor } from "../../shared/color.js";
import { fitsWithin, positive } from "../../shared/numbers.js";
import { alignOffset } from "../text/layout/alignment.js";
import type { QRCodeNode } from "./qr-code.model.js";
import { encodeQR } from "./qr-encoder.js";

export function measureQRCode(node: QRCodeNode, available: number, path: string): FlowItem[] {
  const size = positive(node.size, "El tamaño del código QR");
  if (!fitsWithin(size, available)) {
    throw new RangeError(`El código QR necesita ${size.toFixed(2)} pt de ancho; hay ${available.toFixed(2)} pt disponibles.`);
  }
  const matrix = encodeQR(node.content, node.errorCorrection);
  return [{ kind: "atomic", path, height: size, commands: [
    { kind: "qr", x: alignOffset(node.align, available, size), y: 0, size, matrix, color: resolveColor(node.color) },
  ] }];
}
