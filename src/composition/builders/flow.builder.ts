import { createDividerNode, LineBuilder } from "../../features/divider/divider.js";
import { AlignedImageBuilder } from "../../features/image/image.builder.js";
import { createImageNode } from "../../features/image/image.model.js";
import { ListBuilder } from "../../features/list/list.builder.js";
import { createListNode } from "../../features/list/list.model.js";
import { createPageBreakNode } from "../../features/page-break/page-break.js";
import { AlignedQRCodeBuilder } from "../../features/qr-code/qr-code.builder.js";
import { createQRCodeNode } from "../../features/qr-code/qr-code.model.js";
import { AlignedSVGBuilder } from "../../features/svg/svg.builder.js";
import { createSVGNode } from "../../features/svg/svg.model.js";
import { TableBuilder } from "../../features/table/table.builder.js";
import { createTableNode } from "../../features/table/table.model.js";
import type { CellValue } from "../../features/table/table.model.js";
import { TextBuilder } from "../../features/text/text.builder.js";
import { createTextNode, headingNode, paragraphNode, toSpans } from "../../features/text/text.model.js";
import type { TextContent } from "../../features/text/text.model.js";
import { DEFAULT_GAP } from "../../shared/defaults.js";
import { nonNegative } from "../../shared/numbers.js";
import { requireString } from "../../shared/validate.js";
import type { ColumnWidth } from "../engine/columns.js";
import { createColumnNode } from "../model.js";
import type { ColumnNode, ResourceCache } from "../model.js";

const DEFAULT_PAGE_NUMBER_FORMAT = "Página {page} de {pages}";

const HEADING_SIZES: Readonly<Record<1 | 2 | 3, number>> = { 1: 20, 2: 16, 3: 13 };

abstract class FlowBase {
  constructor(protected readonly node: ColumnNode, protected readonly cache: ResourceCache) {}

  /** Separación vertical entre los elementos, en puntos (12 por defecto). */
  gap(value: number): this {
    this.node.gap = nonNegative(value, "La separación entre elementos");
    return this;
  }

  /**
   * Título en negrita. El nivel 1, 2 o 3 define su tamaño (20, 16 y 13 pt).
   *
   * @example
   * doc.heading("Resumen del pedido", 2);
   */
  heading(content: TextContent, level: 1 | 2 | 3 = 1): TextBuilder {
    if (level !== 1 && level !== 2 && level !== 3) throw new RangeError("El nivel del título debe ser 1, 2 o 3.");
    const node = headingNode(toSpans(content));
    this.node.children.push(node);
    return new TextBuilder(node).fontSize(HEADING_SIZES[level]).bold();
  }

  /**
   * Párrafo de texto. Admite fragmentos con estilos propios; el texto largo continúa en la página siguiente.
   *
   * @example
   * doc.text(["Total: ", { text: "S/ 10", style: { bold: true } }]).alignRight();
   */
  text(content: TextContent): TextBuilder {
    const node = paragraphNode(toSpans(content));
    this.node.children.push(node);
    return new TextBuilder(node);
  }

  /**
   * Lista con viñetas. Usa `ordered()` para numerarla; cada elemento admite fragmentos con estilos.
   *
   * @example
   * doc.list("Primero", "Segundo").ordered();
   */
  list(...items: TextContent[]): ListBuilder {
    const node = createListNode(items.map(toSpans));
    this.node.children.push(node);
    return new ListBuilder(node);
  }

  /**
   * Tabla cuya cabecera son los argumentos; sin argumentos no tiene cabecera. Define los anchos con `widths()` y añade filas con `row()`.
   *
   * @example
   * doc.table("Producto", "Cant.").widths("*", 60).row("Cable", 2);
   */
  table(...headers: CellValue[]): TableBuilder {
    const node = createTableNode();
    this.node.children.push(node);
    const builder = new TableBuilder(node);
    return headers.length ? builder.headerRow(...headers) : builder;
  }

  /**
   * Imagen JPEG o PNG a partir de los bytes del archivo; se reduce si no cabe en el ancho o el alto disponibles.
   * Pasar el mismo `Uint8Array` varias veces la incluye una sola vez en el PDF.
   *
   * @example
   * doc.image(await readFile("logo.png")).width(120);
   */
  image(bytes: Uint8Array): AlignedImageBuilder {
    const node = createImageNode(bytes, this.cache.images);
    this.node.children.push(node);
    return new AlignedImageBuilder(node);
  }

  /**
   * Gráfico SVG dibujado como vectores, con su texto seleccionable; se reduce si no cabe.
   * Sin tamaño, usa el del propio SVG (1 px = 0.75 pt).
   *
   * @example
   * doc.svg(await readFile("grafico.svg", "utf8")).width(400).alignCenter();
   */
  svg(content: string): AlignedSVGBuilder {
    const node = createSVGNode(content, this.cache.svgs);
    this.node.children.push(node);
    return new AlignedSVGBuilder(node);
  }

  /**
   * Código QR vectorial con el contenido indicado.
   *
   * @example
   * doc.qr("https://example.com/pedidos/0001").size(90).alignRight();
   */
  qr(content: string): AlignedQRCodeBuilder {
    const node = createQRCodeNode(content);
    this.node.children.push(node);
    return new AlignedQRCodeBuilder(node);
  }

  /** Línea horizontal que ocupa todo el ancho disponible. */
  divider(): LineBuilder {
    const node = createDividerNode();
    this.node.children.push(node);
    return new LineBuilder(node);
  }

  /** Espacio vertical de exactamente esa altura, en puntos, sin la separación entre elementos. Al inicio de una página se omite. */
  space(height: number): void {
    this.node.children.push({ kind: "space", height: nonNegative(height, "El espacio") });
  }

  protected addRow(widths: readonly ColumnWidth[]): ColumnNode[] {
    if (!widths.length) throw new RangeError("columns() necesita al menos un ancho de columna.");
    const children = widths.map(width => ({ width, node: createColumnNode() }));
    this.node.children.push({ kind: "row", children, gap: DEFAULT_GAP });
    return children.map(child => child.node);
  }
}

/** Flujo del documento y de cada una de sus columnas. */
export class FlowBuilder extends FlowBase {
  /** Continúa el contenido en una página nueva. Solo en el contenido principal; nunca crea páginas vacías. */
  pageBreak(): void {
    this.node.children.push(createPageBreakNode());
  }

  /**
   * Reparte el ancho en columnas lado a lado y devuelve el flujo de cada una. Un número son puntos,
   * `"*"` reparte el resto y `{ weight }` da una proporción. La fila no se divide entre páginas.
   *
   * @example
   * const [izquierda, derecha] = doc.columns("*", 90);
   */
  columns<W extends readonly ColumnWidth[]>(...widths: W): { [K in keyof W]: FlowBuilder } {
    return this.addRow(widths).map(node => new FlowBuilder(node, this.cache)) as { [K in keyof W]: FlowBuilder };
  }
}

/** Flujo del encabezado y del pie: además de lo común, admite `pageNumber()`. */
export class SectionBuilder extends FlowBase {
  /**
   * Numeración de páginas. Usa `{page}` y `{pages}` en el formato.
   *
   * @example
   * doc.footer().pageNumber("Página {page} de {pages}").alignCenter();
   */
  pageNumber(format: string = DEFAULT_PAGE_NUMBER_FORMAT): TextBuilder {
    if (requireString(format, "El formato de numeración") === "") throw new RangeError("El formato de numeración no puede estar vacío.");
    const node = createTextNode([{ text: format }], true);
    this.node.children.push(node);
    return new TextBuilder(node);
  }

  /**
   * Reparte el ancho en columnas lado a lado y devuelve el flujo de cada una, también con `pageNumber()`.
   *
   * @example
   * const [izquierda, derecha] = doc.footer().columns("*", 110);
   */
  columns<W extends readonly ColumnWidth[]>(...widths: W): { [K in keyof W]: SectionBuilder } {
    return this.addRow(widths).map(node => new SectionBuilder(node, this.cache)) as { [K in keyof W]: SectionBuilder };
  }
}
