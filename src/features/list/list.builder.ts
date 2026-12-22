import { integer, nonNegative, positive } from "../../shared/numbers.js";
import { validateTextStyle } from "../text/text-style.js";
import type { TextStyle } from "../text/text-style.js";
import type { ListNode } from "./list.model.js";

/** Ajusta el tipo de marcador, la separación y el estilo de una lista. */
export class ListBuilder {
  constructor(private readonly node: ListNode) {}

  /** Numera los elementos (1., 2., 3.…), empezando en `start`. */
  ordered(start: number = 1): this {
    this.node.ordered = true;
    this.node.start = integer(start, "La numeración inicial");
    return this;
  }

  /** Cambia la viñeta de una lista sin numerar (`"•"` por defecto), por ejemplo `"-"` o `"»"`. */
  bullet(marker: string): this {
    if (typeof marker !== "string") throw new TypeError("La viñeta debe ser texto.");
    if (!marker.trim()) throw new RangeError("La viñeta no puede estar vacía.");
    this.node.ordered = false;
    this.node.bullet = marker;
    return this;
  }

  /** Separación vertical entre elementos, en puntos (4 por defecto). */
  gap(value: number): this {
    this.node.gap = nonNegative(value, "La separación entre elementos de la lista");
    return this;
  }

  /** Distancia desde el borde izquierdo hasta el texto de cada elemento, en puntos. */
  indent(value: number): this {
    this.node.indent = positive(value, "La sangría de la lista");
    return this;
  }

  /** Estilo del texto de la lista: `{ fontSize, bold, color… }`. */
  style(value: TextStyle): this {
    this.node.style = { ...this.node.style, ...validateTextStyle(value) };
    return this;
  }
}
