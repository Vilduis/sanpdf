import type { FlowItem } from "../../composition/engine/types.js";
import { LINE_GRAY, resolveColor } from "../../shared/color.js";
import type { Color, RGBColor } from "../../shared/color.js";
import { DEFAULT_LINE_THICKNESS } from "../../shared/defaults.js";
import { positive } from "../../shared/numbers.js";

export interface DividerNode {
  readonly kind: "divider";
  color: Color | undefined;
  thickness: number;
}

export function createDividerNode(): DividerNode {
  return { kind: "divider", color: undefined, thickness: DEFAULT_LINE_THICKNESS };
}

/** Ajusta el color y el grosor de una línea. */
export class LineBuilder {
  constructor(private readonly node: { color: Color | undefined; thickness: number }) {}

  /** Color de la línea: `"#1F4788"` o `rgb(...)`. */
  color(value: Color): this {
    this.node.color = resolveColor(value);
    return this;
  }

  /** Grosor en puntos (1 por defecto). */
  thickness(value: number): this {
    this.node.thickness = positive(value, "El grosor de la línea");
    return this;
  }
}

export function measureDivider(node: DividerNode, available: number, path: string, primary: RGBColor | undefined): FlowItem[] {
  const thickness = positive(node.thickness, "El grosor de la línea");
  return [{ kind: "atomic", path, height: thickness, commands: [
    { kind: "line", x: 0, y: thickness / 2, dx: available, dy: 0, thickness, color: resolveColor(node.color ?? primary ?? LINE_GRAY) },
  ] }];
}
