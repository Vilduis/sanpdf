import { resolveColor } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { positive } from "../../shared/numbers.js";
import type { QRCodeNode } from "./qr-code.model.js";
import { validateErrorCorrection } from "./qr-encoder.js";
import type { QRErrorCorrection } from "./qr-encoder.js";

export class QRCodeBuilder {
  /** @internal */
  constructor(private readonly node: QRCodeNode) {}
  /** Lado en puntos, incluida la zona de silencio (100 por defecto). */
  size(value: number): this { this.node.size = positive(value, "El tamaño del código QR"); return this; }
  color(value: Color): this { this.node.color = resolveColor(value); return this; }
  /** L, M (por defecto), Q o H: más corrección tolera más daño, pero necesita más módulos. */
  errorCorrection(value: QRErrorCorrection): this { this.node.errorCorrection = validateErrorCorrection(value); return this; }
  alignLeft(): this { this.node.align = "left"; return this; }
  alignCenter(): this { this.node.align = "center"; return this; }
  alignRight(): this { this.node.align = "right"; return this; }
}
