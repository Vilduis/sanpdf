import type { FlowItem } from "../../composition/engine/types.js";
import { resolveColor, rgb } from "../../shared/color.js";
import type { Color } from "../../shared/color.js";
import { positive } from "../../shared/numbers.js";

/** @internal */
export interface DividerNode {
  readonly kind: "divider";
  color: Color;
  thickness: number;
}

export function createDividerNode(): DividerNode {
  return { kind: "divider", color: rgb(0.75, 0.78, 0.82), thickness: 1 };
}

export class DividerBuilder {
  /** @internal */
  constructor(private readonly node: DividerNode) {}
  color(value: Color): this { this.node.color = resolveColor(value); return this; }
  thickness(value: number): this { this.node.thickness = positive(value, "El grosor de la línea"); return this; }
}

export function measureDivider(node: DividerNode, available: number, path: string): FlowItem[] {
  const thickness = positive(node.thickness, "El grosor de la línea");
  return [{ kind: "atomic", path, height: thickness, commands: [
    { kind: "line", x: 0, y: thickness / 2, dx: available, dy: 0, thickness, color: resolveColor(node.color) },
  ] }];
}
