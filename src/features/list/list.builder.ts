import { integer, nonNegative, positive } from "../../shared/numbers.js";
import { validateTextStyle } from "../text/text-style.js";
import type { TextStyle } from "../text/text-style.js";
import type { ListNode } from "./list.model.js";

export class ListBuilder {
  /** @internal */
  constructor(private readonly node: ListNode) {}
  /** Numera los elementos: 1., 2., 3.… A partir de start si se indica. */
  ordered(start: number = 1): this {
    this.node.ordered = true;
    this.node.start = integer(start, "La numeración inicial");
    return this;
  }
  /** Cambia la viñeta de una lista sin numerar ("•" por defecto), por ejemplo "-" o "»". */
  bullet(marker: string): this {
    if (typeof marker !== "string") throw new TypeError("La viñeta debe ser texto.");
    if (!marker.trim()) throw new RangeError("La viñeta no puede estar vacía.");
    this.node.ordered = false;
    this.node.bullet = marker;
    return this;
  }
  /** Separación vertical entre elementos (4 pt por defecto). */
  gap(value: number): this { this.node.gap = nonNegative(value, "El espacio entre elementos de la lista"); return this; }
  /** Distancia desde el borde izquierdo hasta el texto de cada elemento. */
  indent(value: number): this { this.node.indent = positive(value, "La sangría de la lista"); return this; }
  style(value: TextStyle): this { this.node.style = { ...this.node.style, ...validateTextStyle(value) }; return this; }
}
