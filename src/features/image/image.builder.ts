import { positive } from "../../shared/numbers.js";
import type { ImageNode } from "./image.model.js";

export class ImageBuilder {
  /** @internal */
  constructor(private readonly node: ImageNode) {}
  /** Ancho en puntos; si no indicas alto, se conserva la proporción. */
  width(value: number): this { this.node.width = positive(value, "El ancho de la imagen"); return this; }
  /** Alto en puntos; con ancho y alto, la imagen se ajusta dentro de ese recuadro sin deformarse. */
  height(value: number): this { this.node.height = positive(value, "El alto de la imagen"); return this; }
  alignLeft(): this { this.node.align = "left"; return this; }
  alignCenter(): this { this.node.align = "center"; return this; }
  alignRight(): this { this.node.align = "right"; return this; }
}
