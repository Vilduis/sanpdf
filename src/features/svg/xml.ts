import { unsupported } from "./errors.js";

export interface XMLElement {
  readonly name: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly children: (XMLElement | string)[];
  readonly parent: XMLElement | undefined;
}

export const DESCRIPTIVE_ELEMENTS: ReadonlySet<string> = new Set(["title", "desc", "metadata"]);

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const XLINK_NAMESPACE = "http://www.w3.org/1999/xlink";
const MAX_DEPTH = 200;
const MAX_ELEMENTS = 100_000;

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const NAME = /[^\s/>=<"'&]+/y;
const SPACE = /\s*/y;

interface OpenElement {
  readonly tag: string;
  readonly element: XMLElement;
  readonly namespaces: ReadonlyMap<string, string>;
  readonly foreign: boolean;
}

class Parser {
  private position = 0;
  private count = 0;
  private readonly stack: OpenElement[] = [];
  private root: XMLElement | undefined;

  constructor(private readonly source: string) {}

  parse(): XMLElement {
    const { source } = this;
    while (this.position < source.length) {
      const open = source.indexOf("<", this.position);
      const end = open < 0 ? source.length : open;
      if (end > this.position) this.addText(decode(source.slice(this.position, end), message => this.fail(message)));
      if (open < 0) break;
      this.position = open;
      if (this.take("<!--")) this.skipPast("-->");
      else if (this.take("<![CDATA[")) this.addText(this.skipPast("]]>"));
      else if (this.take("<?")) this.skipPast("?>");
      else if (this.take("<!DOCTYPE")) this.skipDoctype();
      else if (this.take("</")) this.closeElement();
      else {
        this.position++;
        this.openElement();
      }
    }
    if (this.stack.length) this.fail(`falta cerrar <${this.stack.at(-1)!.tag}>`);
    return this.root ?? this.fail("no hay ningún elemento <svg>");
  }

  private fail(message: string): never {
    const line = this.source.slice(0, this.position).split("\n").length;
    throw new RangeError(`SVG mal formado (línea ${line}): ${message}.`);
  }

  private take(prefix: string): boolean {
    if (!this.source.startsWith(prefix, this.position)) return false;
    this.position += prefix.length;
    return true;
  }

  private match(pattern: RegExp): string {
    pattern.lastIndex = this.position;
    const found = pattern.exec(this.source)?.[0] ?? "";
    this.position += found.length;
    return found;
  }

  private skipPast(mark: string): string {
    const end = this.source.indexOf(mark, this.position);
    if (end < 0) this.fail(`falta «${mark}»`);
    const skipped = this.source.slice(this.position, end);
    this.position = end + mark.length;
    return skipped;
  }

  private skipDoctype(): void {
    let inSubset = false;
    while (this.position < this.source.length) {
      const char = this.source[this.position]!;
      if (char === '"' || char === "'") {
        this.position++;
        this.skipPast(char);
        continue;
      }
      if (this.take("<!--")) { this.skipPast("-->"); continue; }
      if (this.source.startsWith("<!ENTITY", this.position)) this.fail("no se admiten entidades propias en el DOCTYPE");
      this.position++;
      if (char === "[") inSubset = true;
      else if (char === "]") inSubset = false;
      else if (char === ">" && !inSubset) return;
    }
    this.fail("DOCTYPE sin terminar");
  }

  private addText(text: string): void {
    const current = this.stack.at(-1);
    if (current) current.element.children.push(text);
    else if (text.trim()) this.fail("hay texto fuera del elemento <svg>");
  }

  private readAttributes(): [name: string, value: string][] {
    const attributes: [string, string][] = [];
    const seen = new Set<string>();
    for (;;) {
      const space = this.match(SPACE);
      const next = this.source[this.position];
      if (next === ">" || next === "/" || next === undefined) return attributes;
      const name = this.match(NAME);
      if (!name || (!space && attributes.length)) this.fail("atributo mal escrito");
      this.match(SPACE);
      if (!this.take("=")) this.fail(`el atributo ${name} no tiene valor`);
      this.match(SPACE);
      const quote = this.source[this.position];
      if (quote !== '"' && quote !== "'") this.fail(`el valor de ${name} debe ir entre comillas`);
      this.position++;
      const raw = this.skipPast(quote);
      if (raw.includes("<")) this.fail(`el valor de ${name} contiene «<»`);
      if (seen.has(name)) this.fail(`el atributo ${name} está repetido`);
      seen.add(name);
      attributes.push([name, decode(raw.replace(/[\t\r\n]/g, " "), message => this.fail(message))]);
    }
  }

  private openElement(): void {
    const tag = this.match(NAME);
    if (!tag) this.fail("«<» sin nombre de elemento");
    const raw = this.readAttributes();
    const selfClosing = this.take("/");
    if (!this.take(">")) this.fail(`falta «>» en <${tag}>`);
    const parent = this.stack.at(-1);
    if (!parent && this.root) this.fail("hay más de un elemento raíz");
    if (++this.count > MAX_ELEMENTS) this.fail(`tiene más de ${MAX_ELEMENTS} elementos`);
    let namespaces = parent?.namespaces ?? new Map<string, string>([["xlink", XLINK_NAMESPACE]]);
    for (const [name, value] of raw) {
      if (name !== "xmlns" && !name.startsWith("xmlns:")) continue;
      namespaces = new Map(namespaces).set(name.slice(6), value);
    }
    const colon = tag.indexOf(":");
    const namespace = namespaces.get(colon < 0 ? "" : tag.slice(0, colon));
    const foreign = (parent?.foreign ?? false) || (namespace !== undefined && namespace !== SVG_NAMESPACE)
      || (namespace === undefined && colon >= 0);
    const attributes = new Map<string, string>();
    for (const [name, value] of raw) {
      const split = name.indexOf(":");
      if (split < 0 || name === "xml:space") attributes.set(name, value);
      else if (namespaces.get(name.slice(0, split)) === XLINK_NAMESPACE && name.slice(split + 1) === "href") {
        if (!attributes.has("href")) attributes.set("href", value);
      }
    }
    const element: XMLElement = { name: tag.slice(colon + 1), attributes, children: [], parent: parent?.element };
    if (!parent) {
      if (element.name !== "svg" || foreign) this.fail("el elemento raíz debe ser <svg>");
      this.root = element;
    } else if (!foreign) parent.element.children.push(element);
    if (selfClosing) return;
    if (this.stack.length >= MAX_DEPTH) this.fail(`tiene más de ${MAX_DEPTH} niveles anidados`);
    this.stack.push({ tag, element, namespaces, foreign });
  }

  private closeElement(): void {
    const tag = this.match(NAME);
    this.match(SPACE);
    if (!this.take(">")) this.fail(`falta «>» en </${tag}>`);
    const open = this.stack.pop();
    if (open?.tag !== tag) this.fail(`</${tag}> no corresponde a ningún elemento abierto`);
  }
}

function decode(text: string, fail: (message: string) => never): string {
  if (!text.includes("&")) return text;
  const parts = text.split("&");
  let result = parts[0]!;
  for (const part of parts.slice(1)) {
    const end = part.indexOf(";");
    if (end < 1) fail("«&» sin escapar; escríbelo como &amp;");
    const entity = part.slice(0, end);
    result += characterFor(entity) ?? fail(`entidad desconocida &${entity};`);
    result += part.slice(end + 1);
  }
  return result;
}

function characterFor(entity: string): string | undefined {
  if (Object.hasOwn(ENTITIES, entity)) return ENTITIES[entity];
  const numeric = /^#(?:x([0-9a-fA-F]{1,6})|(\d{1,7}))$/.exec(entity);
  if (!numeric) return undefined;
  const code = numeric[1] === undefined ? Number(numeric[2]) : parseInt(numeric[1], 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : undefined;
}

export function parseXML(source: string): XMLElement {
  return new Parser(source.startsWith("\uFEFF") ? source.slice(1) : source).parse();
}

export function elementChildren(element: XMLElement): XMLElement[] {
  return element.children.filter((child): child is XMLElement => typeof child !== "string");
}

export function requireStaticContent(element: XMLElement): void {
  const child = elementChildren(element).find(item => !DESCRIPTIVE_ELEMENTS.has(item.name));
  if (child) unsupported(`<${child.name}>`);
}
