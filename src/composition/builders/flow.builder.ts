import { DividerBuilder, createDividerNode } from "../../features/divider/divider.js";
import { ImageBuilder } from "../../features/image/image.builder.js";
import { createImageNode } from "../../features/image/image.model.js";
import { loadImage } from "../../features/image/pdf-image.js";
import type { PDFImage } from "../../features/image/pdf-image.js";
import { ListBuilder } from "../../features/list/list.builder.js";
import { createListNode } from "../../features/list/list.model.js";
import { createPageBreakNode } from "../../features/page-break/page-break.js";
import { QRCodeBuilder } from "../../features/qr-code/qr-code.builder.js";
import { createQRCodeNode } from "../../features/qr-code/qr-code.model.js";
import { TableBuilder } from "../../features/table/table.builder.js";
import { createTableNode } from "../../features/table/table.model.js";
import type { CellValue } from "../../features/table/table.model.js";
import { TextBuilder } from "../../features/text/text.builder.js";
import { createTextNode, toSpans } from "../../features/text/text.model.js";
import type { TextContent } from "../../features/text/text.model.js";
import { nonNegative } from "../../shared/numbers.js";
import { requireString } from "../../shared/validate.js";
import type { ColumnWidth } from "../engine/columns.js";
import { DEFAULT_GAP, createColumnNode } from "../model.js";
import type { ColumnNode } from "../model.js";

/** Formato predeterminado de pageNumber(). */
const DEFAULT_PAGE_NUMBER_FORMAT = "Página {page} de {pages}";

/** Tamaño de fuente de heading() para los niveles 1, 2 y 3. */
const HEADING_SIZES: Readonly<Record<1 | 2 | 3, number>> = { 1: 20, 2: 16, 3: 13 };

/** Caché de imágenes por identidad de los bytes: la misma imagen repetida se incluye una sola vez. */
type ImageCache = WeakMap<Uint8Array, PDFImage>;

/**
 * Elementos que se apilan de arriba abajo y comparten el documento, el encabezado, el pie y las columnas.
 * Usa FlowBuilder (documento y columnas) o SectionBuilder (encabezado y pie).
 */
export abstract class FlowBase {
  /** @internal */
  constructor(protected readonly node: ColumnNode, protected readonly images: ImageCache) {}

  /** Separación vertical entre elementos, en puntos (12 por defecto). */
  gap(value: number): this { this.node.gap = nonNegative(value, "La separación entre elementos"); return this; }

  /** Título en negrita; el nivel 1, 2 o 3 define su tamaño (20, 16 y 13 pt). */
  heading(content: TextContent, level: 1 | 2 | 3 = 1): TextBuilder {
    if (level !== 1 && level !== 2 && level !== 3) throw new RangeError("El nivel del título debe ser 1, 2 o 3.");
    return this.text(content).fontSize(HEADING_SIZES[level]).bold();
  }

  /** Texto simple o fragmentos con estilos: ["Total: ", { text: "S/ 10", style: { bold: true } }]. */
  text(content: TextContent): TextBuilder {
    const node = createTextNode(toSpans(content));
    this.node.children.push(node);
    return new TextBuilder(node);
  }

  /** Lista con viñetas; usa ordered() para numerarla. Cada elemento admite fragmentos con estilos. */
  list(...items: TextContent[]): ListBuilder {
    const node = createListNode(items.map(toSpans));
    this.node.children.push(node);
    return new ListBuilder(node);
  }

  /**
   * Tabla con una fila de cabecera (sin argumentos, sin cabecera). Define los anchos con widths()
   * y añade filas con row(): las celdas pueden ser texto, números o Cell.
   */
  table(...headers: CellValue[]): TableBuilder {
    const node = createTableNode();
    this.node.children.push(node);
    const builder = new TableBuilder(node);
    return headers.length ? builder.headerRow(...headers) : builder;
  }

  /**
   * Imagen JPEG o PNG con los bytes del archivo. Los bytes se leen en esta llamada; repetir los mismos
   * bytes la incluye una sola vez en el PDF.
   */
  image(bytes: Uint8Array): ImageBuilder {
    let image = this.images.get(bytes);
    if (image === undefined) {
      image = loadImage(bytes);
      this.images.set(bytes, image);
    }
    const node = createImageNode(image);
    this.node.children.push(node);
    return new ImageBuilder(node);
  }

  qr(content: string): QRCodeBuilder {
    const node = createQRCodeNode(content);
    this.node.children.push(node);
    return new QRCodeBuilder(node);
  }

  /** Línea horizontal que ocupa todo el ancho disponible. */
  divider(): DividerBuilder {
    const node = createDividerNode();
    this.node.children.push(node);
    return new DividerBuilder(node);
  }

  /** Espacio vertical de exactamente esa altura en puntos, sin la separación entre elementos. Al inicio de una página se omite. */
  space(height: number): void {
    this.node.children.push({ kind: "space", height: nonNegative(height, "El espacio") });
  }

  /** @internal */
  protected addRow(widths: readonly ColumnWidth[]): ColumnNode[] {
    if (!widths.length) throw new Error("columns() necesita al menos un ancho de columna.");
    const children = widths.map(width => ({ width, node: createColumnNode() }));
    this.node.children.push({ kind: "row", children, gap: DEFAULT_GAP });
    return children.map(child => child.node);
  }
}

/**
 * Flujo del documento y de cada una de sus columnas.
 */
export class FlowBuilder extends FlowBase {
  /**
   * Continúa el contenido en una página nueva. Solo en el contenido principal (no en columnas).
   * Al inicio de una página no hace nada: nunca crea páginas vacías.
   */
  pageBreak(): void {
    this.node.children.push(createPageBreakNode());
  }

  /**
   * Reparte el ancho en columnas lado a lado y devuelve el flujo de cada una:
   * const [izquierda, derecha] = doc.columns("*", 90). Un número son puntos, "*" reparte el resto
   * y { weight } da una proporción. La fila no se divide entre páginas.
   */
  columns<W extends readonly ColumnWidth[]>(...widths: W): { [K in keyof W]: FlowBuilder } {
    return this.addRow(widths).map(node => new FlowBuilder(node, this.images)) as { [K in keyof W]: FlowBuilder };
  }
}

/**
 * Flujo del encabezado y del pie: además de lo común, admite pageNumber().
 */
export class SectionBuilder extends FlowBase {
  /** Numeración con {page} y {pages}, por ejemplo "Página {page} de {pages}". */
  pageNumber(format: string = DEFAULT_PAGE_NUMBER_FORMAT): TextBuilder {
    if (requireString(format, "El formato de numeración") === "") throw new RangeError("El formato de numeración no puede estar vacío.");
    const node = createTextNode([{ text: format }], true);
    this.node.children.push(node);
    return new TextBuilder(node);
  }

  /**
   * Reparte el ancho en columnas lado a lado y devuelve el flujo de cada una, también con pageNumber():
   * const [izquierda, derecha] = doc.footer().columns("*", 110).
   */
  columns<W extends readonly ColumnWidth[]>(...widths: W): { [K in keyof W]: SectionBuilder } {
    return this.addRow(widths).map(node => new SectionBuilder(node, this.images)) as { [K in keyof W]: SectionBuilder };
  }
}
