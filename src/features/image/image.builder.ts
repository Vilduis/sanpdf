import { positive } from "../../shared/numbers.js";
import type { ImageNode } from "./image.model.js";

/** Ajusta el tamaño de una imagen. */
export class ImageBuilder {
  constructor(protected readonly node: ImageNode) {}

  /** Ancho en puntos. Si no indicas el alto, se conserva la proporción. */
  width(value: number): this {
    this.node.width = positive(value, "El ancho de la imagen");
    return this;
  }

  /** Alto en puntos. Con ancho y alto, la imagen se ajusta dentro de ese recuadro sin deformarse. */
  height(value: number): this {
    this.node.height = positive(value, "El alto de la imagen");
    return this;
  }
}

/** Ajusta el tamaño y la alineación de una imagen dentro del flujo. */
export class AlignedImageBuilder extends ImageBuilder {
  /** Alinea la imagen a la izquierda. */
  alignLeft(): this { this.node.align = "left"; return this; }

  /** Centra la imagen. */
  alignCenter(): this { this.node.align = "center"; return this; }

  /** Alinea la imagen a la derecha. */
  alignRight(): this { this.node.align = "right"; return this; }
}
