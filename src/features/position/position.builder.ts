import { resolveColor } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { finite, positive } from "../../shared/numbers.js";
import { createImageNode } from "../image/image.model.js";
import type { ImageNode } from "../image/image.model.js";
import { loadImage } from "../image/pdf-image.js";
import type { PDFImage } from "../image/pdf-image.js";
import { createQRCodeNode } from "../qr-code/qr-code.model.js";
import type { QRCodeNode } from "../qr-code/qr-code.model.js";
import { validateErrorCorrection } from "../qr-code/qr-encoder.js";
import type { QRErrorCorrection } from "../qr-code/qr-encoder.js";
import { TextBuilder } from "../text/text.builder.js";
import { createTextNode, toSpans } from "../text/text.model.js";
import type { TextContent } from "../text/text.model.js";
import { createPlacedBox, createPlacedLine } from "./position.model.js";
import type { PlacedBox, PlacedLine, PlacedNode, PlacedShape } from "./position.model.js";

/** Opciones de at(x, y).text(). */
export interface PlacedTextOptions {
  /** Ancho de la caja en puntos. Sin él, el texto se ajusta hasta el margen derecho de la página. */
  readonly width?: number;
}

export class PlacedImageBuilder {
  /** @internal */
  constructor(private readonly node: ImageNode) {}
  /** Ancho en puntos; si no indicas alto, se conserva la proporción. */
  width(value: number): this { this.node.width = positive(value, "El ancho de la imagen"); return this; }
  /** Alto en puntos; con ancho y alto, la imagen se ajusta dentro de ese recuadro sin deformarse. */
  height(value: number): this { this.node.height = positive(value, "El alto de la imagen"); return this; }
}

export class PlacedQRBuilder {
  /** @internal */
  constructor(private readonly node: QRCodeNode) {}
  /** Lado en puntos, incluida la zona de silencio (100 por defecto). */
  size(value: number): this { this.node.size = positive(value, "El tamaño del código QR"); return this; }
  color(value: Color): this { this.node.color = resolveColor(value); return this; }
  errorCorrection(value: QRErrorCorrection): this { this.node.errorCorrection = validateErrorCorrection(value); return this; }
}

export class PlacedBoxBuilder {
  /** @internal */
  constructor(private readonly shape: PlacedBox) {}
  fill(value: Color): this { this.shape.fill = resolveColor(value); return this; }
  /** Borde del recuadro; width en puntos (0.5 por defecto). */
  border(value: Color, width?: number): this {
    this.shape.border = resolveColor(value);
    if (width !== undefined) this.shape.borderWidth = positive(width, "El grosor del borde");
    return this;
  }
}

export class PlacedLineBuilder {
  /** @internal */
  constructor(private readonly shape: PlacedLine) {}
  color(value: Color): this { this.shape.color = resolveColor(value); return this; }
  thickness(value: number): this { this.shape.thickness = positive(value, "El grosor de la línea"); return this; }
}

/**
 * Posición exacta en la página actual del flujo, en puntos desde la esquina superior izquierda.
 * Lo que se coloca aquí no ocupa espacio ni mueve el flujo.
 */
export class PositionBuilder {
  /** @internal */
  constructor(
    private readonly append: (node: PlacedNode) => void,
    private readonly images: WeakMap<Uint8Array, PDFImage>,
    private readonly x: number,
    private readonly y: number,
  ) {
    finite(x, "x");
    finite(y, "y");
  }

  private place(shape: PlacedShape): void {
    this.append({ kind: "placed", x: this.x, y: this.y, shape });
  }

  text(content: TextContent, options: PlacedTextOptions = {}): TextBuilder {
    const node = createTextNode(toSpans(content));
    const width = options.width === undefined ? undefined : positive(options.width, "El ancho del texto");
    this.place({ kind: "text", node, width });
    return new TextBuilder(node);
  }

  /** Imagen JPEG o PNG con los bytes del archivo. Sin tamaño, 1 píxel = 1 punto. */
  image(bytes: Uint8Array): PlacedImageBuilder {
    let image = this.images.get(bytes);
    if (image === undefined) {
      image = loadImage(bytes);
      this.images.set(bytes, image);
    }
    const node = createImageNode(image);
    this.place({ kind: "image", node });
    return new PlacedImageBuilder(node);
  }

  qr(content: string): PlacedQRBuilder {
    const node = createQRCodeNode(content);
    this.place({ kind: "qr", node });
    return new PlacedQRBuilder(node);
  }

  /** Recuadro con relleno y/o borde (sin ninguno, un borde negro). */
  box(width: number, height: number): PlacedBoxBuilder {
    const shape = createPlacedBox(positive(width, "El ancho del recuadro"), positive(height, "El alto del recuadro"));
    this.place(shape);
    return new PlacedBoxBuilder(shape);
  }

  /** Línea recta hasta el punto (x2, y2). */
  line(x2: number, y2: number): PlacedLineBuilder {
    const shape = createPlacedLine(finite(x2, "x2"), finite(y2, "y2"));
    this.place(shape);
    return new PlacedLineBuilder(shape);
  }
}
