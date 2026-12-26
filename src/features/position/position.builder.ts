import { resolveColor } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { resolveBorder } from "../../shared/border.js";
import { coordinates, finite, positive } from "../../shared/numbers.js";
import { LineBuilder } from "../divider/divider.js";
import { createImageNode } from "../image/image.model.js";
import { ImageBuilder } from "../image/image.builder.js";
import { QRCodeBuilder } from "../qr-code/qr-code.builder.js";
import { createQRCodeNode } from "../qr-code/qr-code.model.js";
import { SVGBuilder } from "../svg/svg.builder.js";
import { createSVGNode } from "../svg/svg.model.js";
import type { ResourceCache } from "../../composition/model.js";
import { TextBuilder } from "../text/text.builder.js";
import { paragraphNode, toSpans } from "../text/text.model.js";
import type { TextContent } from "../text/text.model.js";
import { createPlacedBox, createPlacedLine } from "./position.model.js";
import type { PlacedBox, PlacedNode, PlacedShape } from "./position.model.js";

/** Opciones de `at(x, y).text()`. */
export interface PlacedTextOptions {
  /** Ancho de la caja en puntos. Sin él, el texto se ajusta hasta el margen derecho de la página. */
  readonly width?: number;
}

/** Ajusta el relleno y el borde de un recuadro colocado con `at()`. */
export class PlacedBoxBuilder {
  constructor(private readonly shape: PlacedBox) {}

  /** Color de fondo del recuadro. */
  fill(value: Color): this {
    this.shape.fill = resolveColor(value);
    return this;
  }

  /** Borde del recuadro; `width` en puntos (0.5 por defecto). */
  border(value: Color, width?: number): this {
    Object.assign(this.shape, resolveBorder(value, width));
    return this;
  }
}

/**
 * Coloca elementos en una posición exacta de la página actual, en puntos desde la esquina superior izquierda.
 * Lo que se coloca aquí no ocupa espacio ni mueve el flujo.
 */
export class PositionBuilder {
  constructor(
    private readonly append: (node: PlacedNode) => void,
    private readonly cache: ResourceCache,
    private readonly x: number,
    private readonly y: number,
  ) {
    coordinates(x, y);
  }

  private place(shape: PlacedShape): void {
    this.append({ kind: "placed", x: this.x, y: this.y, shape });
  }

  /**
   * Texto con su esquina superior izquierda en este punto.
   *
   * @example
   * doc.at(400, 100).text("Lima, 26 de septiembre", { width: 150 }).alignRight();
   */
  text(content: TextContent, options: PlacedTextOptions = {}): TextBuilder {
    const node = paragraphNode(toSpans(content));
    const width = options.width === undefined ? undefined : positive(options.width, "El ancho del texto");
    this.place({ kind: "text", node, width });
    return new TextBuilder(node);
  }

  /** Imagen JPEG o PNG a partir de los bytes del archivo. Sin tamaño, cada píxel mide un punto. */
  image(bytes: Uint8Array): ImageBuilder {
    const node = createImageNode(bytes, this.cache.images);
    this.place({ kind: "image", node });
    return new ImageBuilder(node);
  }

  /** Gráfico SVG dibujado como vectores. Sin tamaño, usa el del propio SVG (1 px = 0.75 pt). */
  svg(content: string): SVGBuilder {
    const node = createSVGNode(content, this.cache.svgs);
    this.place({ kind: "svg", node });
    return new SVGBuilder(node);
  }

  /** Código QR con el contenido indicado. */
  qr(content: string): QRCodeBuilder {
    const node = createQRCodeNode(content);
    this.place({ kind: "qr", node });
    return new QRCodeBuilder(node);
  }

  /** Recuadro con relleno, borde o ambos. Sin ninguno, se dibuja un borde negro. */
  box(width: number, height: number): PlacedBoxBuilder {
    const shape = createPlacedBox(positive(width, "El ancho del recuadro"), positive(height, "El alto del recuadro"));
    this.place(shape);
    return new PlacedBoxBuilder(shape);
  }

  /** Línea recta desde este punto hasta `(x2, y2)`. */
  line(x2: number, y2: number): LineBuilder {
    const shape = createPlacedLine(finite(x2, "x2"), finite(y2, "y2"));
    this.place(shape);
    return new LineBuilder(shape);
  }
}
