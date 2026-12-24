import { resolveColor } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { positive } from "../../shared/numbers.js";
import type { QRCodeNode } from "./qr-code.model.js";
import { validateErrorCorrection } from "./qr-encoder.js";
import type { QRErrorCorrection } from "./qr-encoder.js";

/** Ajusta el tamaño, el color y la corrección de errores de un código QR. */
export class QRCodeBuilder {
  constructor(protected readonly node: QRCodeNode) {}

  /** Lado en puntos, incluida la zona de silencio (100 por defecto). */
  size(value: number): this {
    this.node.size = positive(value, "El tamaño del código QR");
    return this;
  }

  /** Color de los módulos: `"#1F4788"` o `rgb(...)`. */
  color(value: Color): this {
    this.node.color = resolveColor(value);
    return this;
  }

  /** `"L"`, `"M"` (por defecto), `"Q"` o `"H"`: más corrección tolera más daño, pero necesita más módulos. */
  errorCorrection(value: QRErrorCorrection): this {
    this.node.errorCorrection = validateErrorCorrection(value);
    return this;
  }
}

/** Ajusta el código QR y su alineación dentro del flujo. */
export class AlignedQRCodeBuilder extends QRCodeBuilder {
  /** Alinea el código QR a la izquierda. */
  alignLeft(): this { this.node.align = "left"; return this; }

  /** Centra el código QR. */
  alignCenter(): this { this.node.align = "center"; return this; }

  /** Alinea el código QR a la derecha. */
  alignRight(): this { this.node.align = "right"; return this; }
}
