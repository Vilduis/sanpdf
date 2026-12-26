import { cascade, parseStyleSheet } from "./css.js";
import type { StyleSheet } from "./css.js";
import { invalid, requireFixedValue, unsupported } from "./errors.js";
import { parseLength, parseNumber, splitList } from "./lengths.js";
import { fillPaint, parseReference, strokeOf } from "./paint.js";
import type { References } from "./paint.js";
import { boundingBox, corners, ellipsePath, parsePathData, pathBox, polygonPath, rectanglePath } from "./paths.js";
import type { Box, Segment } from "./paths.js";
import type { Clip, ClipShape, GroupNode, SceneNode, ShapeNode, TextSceneNode } from "./scene.js";
import { INITIAL_STYLE, checkDeclarations, inheritStyle, ownStyle } from "./style.js";
import type { InheritedStyle, OwnStyle } from "./style.js";
import { layoutSVGText } from "./text.js";
import { IDENTITY, fitViewBox, multiply, parseViewBox, translation } from "./transforms.js";
import type { Matrix } from "./transforms.js";
import { DESCRIPTIVE_ELEMENTS, elementChildren, requireStaticContent } from "./xml.js";
import type { XMLElement } from "./xml.js";

const MAX_COMPLEXITY = 1_000_000;
const MAX_NESTING = 200;

const DEFINITIONS: ReadonlySet<string> = new Set([
  ...DESCRIPTIVE_ELEMENTS, "style", "script", "defs", "symbol", "linearGradient", "radialGradient", "stop",
  "clipPath", "filter", "mask", "pattern", "marker", "cursor", "view", "font", "font-face",
]);

const SHAPES: ReadonlySet<string> = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);

interface Computed {
  readonly style: InheritedStyle;
  readonly own: OwnStyle;
}

interface Size {
  readonly width: number | undefined;
  readonly height: number | undefined;
}

class Converter implements References {
  private readonly ids = new Map<string, XMLElement>();
  private readonly sheet: StyleSheet;
  private readonly declarations = new Map<XMLElement, ReadonlyMap<string, string>>();
  private readonly inherited = new Map<XMLElement, Computed>();
  private readonly active = new Set<XMLElement>();
  private complexity = 0;
  private percentBase = 0;

  constructor(private readonly root: XMLElement) {
    const styles: string[] = [];
    const pending = [root];
    for (let element = pending.pop(); element; element = pending.pop()) {
      const id = element.attributes.get("id");
      if (id !== undefined && !this.ids.has(id)) this.ids.set(id, element);
      if (element.name === "style") {
        const css = element.children.filter(child => typeof child === "string").join("");
        const media = element.attributes.get("media")?.trim();
        if (media && media !== "all" && css.trim()) unsupported("@media");
        styles.push(css);
      }
      for (const child of elementChildren(element).reverse()) pending.push(child);
    }
    this.sheet = parseStyleSheet(styles.join("\n"));
  }

  find(id: string): XMLElement | undefined {
    return this.ids.get(id);
  }

  charge(cost: number): void {
    this.complexity += cost;
    if (this.complexity > MAX_COMPLEXITY) invalid("es demasiado complejo (demasiados elementos al expandirlo).");
  }

  computed(element: XMLElement, parent?: InheritedStyle): Computed {
    const stored = parent === undefined ? this.inherited.get(element) : undefined;
    if (stored) return stored;
    const inheritedFrom = parent ?? (element.parent ? this.computed(element.parent).style : INITIAL_STYLE);
    let declared = this.declarations.get(element);
    if (!declared) {
      declared = cascade(element, this.sheet);
      this.declarations.set(element, declared);
    }
    checkDeclarations(declared);
    let style = inheritStyle(declared, inheritedFrom, this.percentBase);
    const space = element.attributes.get("xml:space");
    if (space !== undefined) style = { ...style, preserveSpace: space === "preserve" };
    const result = { style, own: ownStyle(declared) };
    if (parent === undefined) this.inherited.set(element, result);
    return result;
  }

  convertRoot(port: Box): GroupNode {
    const viewBox = this.root.attributes.get("viewBox");
    const box = viewBox === undefined ? port : parseViewBox(viewBox);
    this.usePercentBase(box);
    const matrix = viewBox === undefined ? IDENTITY : fitViewBox(box, port, this.root.attributes.get("preserveAspectRatio"));
    const { style, own } = this.computed(this.root);
    const children = own.display ? this.children(this.root, style, box) : [];
    const content = this.group(children, matrix, 1, undefined);
    return this.withClip(this.group([content], own.transform, own.opacity, undefined), own.clipPath, box);
  }

  private usePercentBase(viewport: Box): void {
    this.percentBase = Math.hypot(viewport.width, viewport.height) / Math.SQRT2;
  }

  private group(children: readonly SceneNode[], transform: Matrix, opacity: number, clip: Clip | undefined): GroupNode {
    const points = children.flatMap(child => child.box ? corners(child.box, child.transform) : []);
    return { kind: "group", transform, opacity, clip, children, box: boundingBox(points) };
  }

  private withClip<T extends SceneNode>(node: T, reference: string | undefined, viewport: Box): T {
    if (reference === undefined) return node;
    return { ...node, clip: this.clip(reference, node.box, viewport) };
  }

  private children(element: XMLElement, style: InheritedStyle, viewport: Box): SceneNode[] {
    const nodes: SceneNode[] = [];
    for (const child of elementChildren(element)) {
      const node = this.convert(child, style, viewport);
      if (node) nodes.push(node);
    }
    return nodes;
  }

  private convert(element: XMLElement, parent: InheritedStyle, viewport: Box): SceneNode | undefined {
    if (DEFINITIONS.has(element.name)) return undefined;
    this.charge(1);
    const { style, own } = this.computed(element, parent);
    if (!own.display) return undefined;
    if (this.active.size >= MAX_NESTING) invalid("tiene demasiados niveles de <use> anidados.");
    this.active.add(element);
    const node = this.node(element, style, own, viewport);
    this.active.delete(element);
    return node && this.withClip(node, own.clipPath, viewport);
  }

  private node(element: XMLElement, style: InheritedStyle, own: OwnStyle, viewport: Box): SceneNode | undefined {
    const { name } = element;
    if (SHAPES.has(name)) return this.shape(element, style, own, viewport);
    switch (name) {
      case "g": case "a": return this.group(this.children(element, style, viewport), own.transform, own.opacity, undefined);
      case "text": return this.text(element, style, own, viewport);
      case "use": return this.use(element, style, own, viewport);
      case "svg": return this.viewport(element, style, own, viewport, { width: undefined, height: undefined });
      default: return unsupported(`<${name}>`);
    }
  }

  private length(element: XMLElement, name: string, percentBase: number, style: InheritedStyle,
    fallback: number = 0): number {
    const value = element.attributes.get(name)?.trim();
    if (value === undefined || value === "" || value === "auto") return fallback;
    requireFixedValue(value);
    return parseLength(value, name, { percentBase, fontSize: style.fontSize });
  }

  private geometry(element: XMLElement, style: InheritedStyle, viewport: Box): Segment[] {
    const diagonal = Math.hypot(viewport.width, viewport.height) / Math.SQRT2;
    const x = (name: string, fallback?: number) => this.length(element, name, viewport.width, style, fallback);
    const y = (name: string, fallback?: number) => this.length(element, name, viewport.height, style, fallback);
    const size = (value: number, name: string) => value >= 0 ? value : invalid(`${name} no puede ser negativo.`);
    const radii = (): [number, number] => {
      const rx = x("rx", -1);
      const ry = y("ry", -1);
      return [size(rx < 0 ? Math.max(0, ry) : rx, "rx"), size(ry < 0 ? Math.max(0, rx) : ry, "ry")];
    };
    switch (element.name) {
      case "path": {
        const data = element.attributes.get("d") ?? "";
        requireFixedValue(data);
        return parsePathData(data);
      }
      case "rect": {
        const width = size(x("width"), "width");
        const height = size(y("height"), "height");
        if (!width || !height) return [];
        const [rx, ry] = radii();
        return rectanglePath(x("x"), y("y"), width, height, Math.min(rx, width / 2), Math.min(ry, height / 2));
      }
      case "circle": {
        const radius = size(this.length(element, "r", diagonal, style), "r");
        return radius ? ellipsePath(x("cx"), y("cy"), radius, radius) : [];
      }
      case "ellipse": {
        const [rx, ry] = radii();
        return rx && ry ? ellipsePath(x("cx"), y("cy"), rx, ry) : [];
      }
      case "line": return [["M", x("x1"), y("y1")], ["L", x("x2"), y("y2")]];
      default: {
        const points = splitList((element.attributes.get("points") ?? "").replace(/(\d)-/g, "$1 -"))
          .map(value => parseNumber(value, "points"));
        if (points.length % 2) invalid("points necesita pares de coordenadas.");
        return polygonPath(points, element.name === "polygon");
      }
    }
  }

  private shape(element: XMLElement, style: InheritedStyle, own: OwnStyle, viewport: Box): ShapeNode {
    requireStaticContent(element);
    const path = this.geometry(element, style, viewport);
    this.charge(path.length);
    const box = pathBox(path);
    const fillable = element.name !== "line" && box !== undefined && box.width > 0 && box.height > 0;
    return {
      kind: "shape", transform: own.transform, opacity: own.opacity, clip: undefined, box, path,
      evenOdd: style.fillEvenOdd, strokeFirst: style.strokeFirst,
      fill: fillable ? fillPaint(style, box, viewport, this) : undefined,
      stroke: path.length ? strokeOf(style, box, viewport, this) : undefined,
    };
  }

  private text(element: XMLElement, style: InheritedStyle, own: OwnStyle, viewport: Box): TextSceneNode {
    const { runs, box } = layoutSVGText(element, style, own.alignmentBaseline, viewport, this);
    return { kind: "text", transform: own.transform, opacity: own.opacity, clip: undefined, box, runs };
  }

  private target(element: XMLElement): XMLElement {
    const href = element.attributes.get("href")?.trim() ?? "";
    const target = href.startsWith("#") ? this.find(href.slice(1)) : undefined;
    if (!target) invalid(`<use> apunta a "${href}", que no existe en el SVG.`);
    let recursive = this.active.has(target);
    for (let current: XMLElement | undefined = element; current; current = current.parent) {
      recursive ||= current === target;
    }
    if (recursive) invalid("hay un <use> que se referencia a sí mismo.");
    return target;
  }

  private use(element: XMLElement, style: InheritedStyle, own: OwnStyle, viewport: Box): GroupNode {
    const target = this.target(element);
    const transform = multiply(own.transform, translation(
      this.length(element, "x", viewport.width, style), this.length(element, "y", viewport.height, style)));
    let node: SceneNode | undefined;
    if (target.name === "symbol" || target.name === "svg") {
      this.charge(1);
      const computed = this.computed(target, style);
      const size = {
        width: element.attributes.has("width") ? this.length(element, "width", viewport.width, style) : undefined,
        height: element.attributes.has("height") ? this.length(element, "height", viewport.height, style) : undefined,
      };
      if (computed.own.display) {
        this.active.add(target);
        node = this.viewport(target, computed.style, computed.own, viewport, size);
        this.active.delete(target);
      }
    } else node = this.convert(target, style, viewport);
    return this.group(node ? [node] : [], transform, own.opacity, undefined);
  }

  private viewport(element: XMLElement, style: InheritedStyle, own: OwnStyle, outer: Box,
    size: Size): GroupNode | undefined {
    const port = {
      x: this.length(element, "x", outer.width, style),
      y: this.length(element, "y", outer.height, style),
      width: size.width ?? this.length(element, "width", outer.width, style, outer.width),
      height: size.height ?? this.length(element, "height", outer.height, style, outer.height),
    };
    if (!(port.width > 0 && port.height > 0)) return undefined;
    const viewBox = element.attributes.get("viewBox");
    const box = viewBox === undefined ? { x: 0, y: 0, width: port.width, height: port.height } : parseViewBox(viewBox);
    const matrix = viewBox === undefined ? translation(port.x, port.y)
      : fitViewBox(box, port, element.attributes.get("preserveAspectRatio"));
    this.usePercentBase(box);
    const content = this.group(this.children(element, style, box), matrix, 1, undefined);
    this.usePercentBase(outer);
    const clip: Clip | undefined = own.overflowVisible ? undefined : {
      matrix: IDENTITY, clip: undefined,
      shapes: [{ kind: "path", evenOdd: false, matrix: IDENTITY,
        path: rectanglePath(port.x, port.y, port.width, port.height, 0, 0) }],
    };
    return this.group([this.group([content], IDENTITY, 1, clip)], own.transform, own.opacity, undefined);
  }

  private clip(value: string, box: Box | undefined, viewport: Box): Clip {
    const reference = parseReference(value) ?? unsupported(`clip-path: ${value}`);
    const element = this.find(reference.id);
    if (element?.name !== "clipPath") invalid(`clip-path apunta a "#${reference.id}", que no es un <clipPath> del SVG.`);
    if (this.active.has(element)) invalid("hay un clip-path que se referencia a sí mismo.");
    this.charge(1);
    this.active.add(element);
    const units = element.attributes.get("clipPathUnits") ?? "userSpaceOnUse";
    if (units !== "userSpaceOnUse" && units !== "objectBoundingBox") invalid(`clipPathUnits incorrecto: "${units}".`);
    const { style, own } = this.computed(element);
    let bounds: Matrix | undefined = IDENTITY;
    if (units === "objectBoundingBox") {
      bounds = box && box.width > 0 && box.height > 0 ? [box.width, 0, 0, box.height, box.x, box.y] : undefined;
    }
    const shapes = bounds && own.display
      ? elementChildren(element).flatMap(child => this.clipShape(child, style, viewport)) : [];
    const clip = own.clipPath === undefined ? undefined : this.clip(own.clipPath, box, viewport);
    this.active.delete(element);
    return { matrix: multiply(bounds ?? IDENTITY, own.transform), shapes, clip };
  }

  private clipShape(element: XMLElement, parent: InheritedStyle, viewport: Box): ClipShape[] {
    if (DESCRIPTIVE_ELEMENTS.has(element.name)) return [];
    this.charge(1);
    const { style, own } = this.computed(element, parent);
    if (!own.display) return [];
    if (own.clipPath !== undefined) unsupported("clip-path dentro de un <clipPath>");
    if (element.name === "use") {
      const offset = translation(this.length(element, "x", viewport.width, style),
        this.length(element, "y", viewport.height, style));
      const target = this.target(element);
      if (!SHAPES.has(target.name) && target.name !== "text") unsupported(`<${target.name}> dentro de un <clipPath>`);
      const outer = multiply(own.transform, offset);
      return this.clipShape(target, style, viewport).map(shape => ({ ...shape, matrix: multiply(outer, shape.matrix) }));
    }
    if (element.name === "text") {
      const { runs } = layoutSVGText(element, style, own.alignmentBaseline, viewport, this);
      return style.visible ? [{ kind: "text", runs, matrix: own.transform }] : [];
    }
    if (!SHAPES.has(element.name)) unsupported(`<${element.name}> dentro de un <clipPath>`);
    requireStaticContent(element);
    const path = this.geometry(element, style, viewport);
    this.charge(path.length);
    return style.visible && path.length
      ? [{ kind: "path", path, evenOdd: style.clipEvenOdd, matrix: own.transform }] : [];
  }
}

export function buildScene(root: XMLElement, port: Box): GroupNode {
  return new Converter(root).convertRoot(port);
}
