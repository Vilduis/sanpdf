import { PageSizes, validatePageSize } from "../core/page-sizes.js";
import type { PageSize, PageSizeName } from "../core/page-sizes.js";
import type { PDFDocumentOptions } from "../core/pdf-document.js";
import { PositionBuilder } from "../features/position/position.builder.js";
import { validateFont } from "../features/text/fonts/standard-fonts.js";
import type { StandardFont } from "../features/text/fonts/standard-fonts.js";
import type { TextStyle } from "../features/text/text-style.js";
import { positive } from "../shared/numbers.js";
import { requireBoolean, requireString } from "../shared/validate.js";
import { resolveInsets } from "../shared/spacing.js";
import type { Spacing } from "../shared/spacing.js";
import { FlowBuilder, SectionBuilder } from "./builders/flow.builder.js";
import { paginate } from "./engine/paginate.js";
import { render } from "./engine/render.js";
import type { PagePlan } from "./engine/types.js";
import { createColumnNode } from "./model.js";
import type { ColumnNode, PageDefinition } from "./model.js";

export interface PDFOptions extends PDFDocumentOptions {
  /** Tamaño de página: "A4" (por defecto), "A5", "Letter", "Legal" o [ancho, alto] en puntos. */
  readonly size?: PageSizeName | PageSize;
  /** Página horizontal (apaisada). */
  readonly landscape?: boolean;
  /** Margen en puntos: un número para los cuatro lados o { top, right, bottom, left }. 40 por defecto. */
  readonly margin?: Spacing;
  /** Fuente estándar del texto (Helvetica por defecto). */
  readonly font?: StandardFont;
  /** Tamaño de fuente en puntos (12 por defecto). */
  readonly fontSize?: number;
}

/**
 * Documento PDF. Los métodos de flujo (text, table, image…) añaden contenido que se pagina solo;
 * header(), footer() y columns() diseñan la página y at(x, y) coloca elementos en una posición exacta.
 */
export class PDF extends FlowBuilder {
  private readonly options: PDFOptions;
  private readonly size: PageSize;
  private readonly style: TextStyle;
  private headerFlow: SectionBuilder | undefined;
  private footerFlow: SectionBuilder | undefined;
  private headerNode: ColumnNode | undefined;
  private footerNode: ColumnNode | undefined;

  constructor(options: PDFOptions = {}) {
    super(createColumnNode(), new WeakMap());
    if (typeof options !== "object" || options === null) throw new TypeError("Las opciones de PDF deben ser un objeto.");
    for (const key of METADATA_KEYS) if (options[key] !== undefined) requireString(options[key], `La opción ${key}`);
    if (options.landscape !== undefined) requireBoolean(options.landscape, "La opción landscape");
    if (options.compress !== undefined) requireBoolean(options.compress, "La opción compress");
    this.options = { ...options };
    this.size = resolveSize(options.size ?? "A4");
    resolveInsets(options.margin ?? DEFAULT_MARGIN);
    if (options.font !== undefined) validateFont(options.font);
    if (options.fontSize !== undefined) positive(options.fontSize, "El tamaño de fuente");
    this.style = {
      ...(options.font === undefined ? {} : { font: options.font }),
      ...(options.fontSize === undefined ? {} : { fontSize: options.fontSize }),
    };
  }

  /** Encabezado repetido en todas las páginas. Varias llamadas añaden elementos al mismo encabezado. */
  header(): SectionBuilder {
    if (!this.headerFlow) {
      this.headerNode = createColumnNode();
      this.headerFlow = new SectionBuilder(this.headerNode, this.images);
    }
    return this.headerFlow;
  }

  /** Pie repetido en todas las páginas; admite pageNumber(). Varias llamadas añaden elementos al mismo pie. */
  footer(): SectionBuilder {
    if (!this.footerFlow) {
      this.footerNode = createColumnNode();
      this.footerFlow = new SectionBuilder(this.footerNode, this.images);
    }
    return this.footerFlow;
  }

  /**
   * Coloca un elemento en la página actual del flujo, en puntos desde la esquina superior izquierda.
   * No ocupa espacio: el texto y las tablas siguientes continúan donde estaban.
   */
  at(x: number, y: number): PositionBuilder {
    return new PositionBuilder(placed => { this.node.children.push(placed); }, this.images, x, y);
  }

  /** Número de páginas que tendrá el documento con el contenido actual. */
  get pageCount(): number { return this.plan().length; }

  /** Genera el archivo PDF. Puede llamarse varias veces; el documento no cambia. */
  toBytes(): Uint8Array {
    const { title, author, subject, keywords, creator, compress } = this.options;
    const metadata: PDFDocumentOptions = {
      ...(title === undefined ? {} : { title }), ...(author === undefined ? {} : { author }),
      ...(subject === undefined ? {} : { subject }), ...(keywords === undefined ? {} : { keywords }),
      ...(creator === undefined ? {} : { creator }), ...(compress === undefined ? {} : { compress }),
    };
    return render(this.plan(), metadata).toBytes();
  }

  /** Guarda el PDF en disco. Solo está disponible en Node.js. */
  async save(path: string): Promise<void> {
    if (typeof path !== "string" || !path.trim()) throw new TypeError("save() necesita la ruta del archivo.");
    const bytes = this.toBytes();
    const specifier = "node:fs/promises";
    let fs: FileSystem;
    try {
      fs = await import(specifier);
    } catch {
      throw new Error("save() solo está disponible en Node.js. En el navegador usa toBytes().");
    }
    await fs.writeFile(path, bytes);
  }

  private plan(): PagePlan[] {
    const definition: PageDefinition = {
      size: this.size,
      landscape: this.options.landscape ?? false,
      margins: this.options.margin ?? DEFAULT_MARGIN,
      style: this.style,
      header: this.headerNode,
      content: this.node,
      footer: this.footerNode,
    };
    return paginate(definition, "documento");
  }
}

/** Margen predeterminado en puntos. */
const DEFAULT_MARGIN = 40;

const METADATA_KEYS = ["title", "author", "subject", "keywords", "creator"] as const;

/** Parte de node:fs/promises que usa save(); evita depender de @types/node. */
interface FileSystem {
  writeFile(path: string, data: Uint8Array): Promise<void>;
}

function resolveSize(value: PageSizeName | PageSize): PageSize {
  if (typeof value === "string") {
    if (!Object.hasOwn(PageSizes, value)) {
      throw new Error(`Tamaño de página desconocido: "${value}". Usa ${Object.keys(PageSizes).join(", ")} o [ancho, alto].`);
    }
    return PageSizes[value];
  }
  if (!Array.isArray(value) || value.length !== 2) throw new TypeError("El tamaño de página debe ser un nombre o [ancho, alto].");
  validatePageSize(value[0], value[1]);
  return value;
}
