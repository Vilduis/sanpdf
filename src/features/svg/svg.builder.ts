import { positive } from "../../shared/numbers.js";
import type { SVGNode } from "./svg.model.js";

/** Ajusta el tamaño de un gráfico SVG. */
export class SVGBuilder {
  constructor(protected readonly node: SVGNode) {}

  /** Ancho en puntos. Si no indicas el alto, se conserva la proporción. */
  width(value: number): this {
    this.node.width = positive(value, "El ancho del SVG");
    return this;
  }

  /** Alto en puntos. Con ancho y alto, el gráfico se ajusta dentro de ese recuadro sin deformarse. */
  height(value: number): this {
    this.node.height = positive(value, "El alto del SVG");
    return this;
  }
}

/** Ajusta el tamaño y la alineación de un gráfico SVG dentro del flujo. */
export class AlignedSVGBuilder extends SVGBuilder {
  /** Alinea el gráfico a la izquierda. */
  alignLeft(): this { this.node.align = "left"; return this; }

  /** Centra el gráfico. */
  alignCenter(): this { this.node.align = "center"; return this; }

  /** Alinea el gráfico a la derecha. */
  alignRight(): this { this.node.align = "right"; return this; }
}
