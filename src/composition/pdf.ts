import { PageSizes, validatePageSize } from "../core/page-sizes.js";
import type { PageSize, PageSizeName } from "../core/page-sizes.js";
import { METADATA_KEYS } from "../core/pdf-document.js";
import type { PDFDocumentOptions } from "../core/pdf-document.js";
import { PositionBuilder } from "../features/position/position.builder.js";
import { validateFont } from "../features/text/fonts/standard-fonts.js";
import type { StandardFont } from "../features/text/fonts/standard-fonts.js";
import type { TextStyle } from "../features/text/text-style.js";
import { DEFAULT_MARGIN } from "../shared/defaults.js";
import { positive } from "../shared/numbers.js";
import { requireBoolean, requireString } from "../shared/validate.js";
import { resolveInsets } from "../shared/spacing.js";
import type { OutputBytes } from "../shared/byte-writer.js";
import type { RGBColor } from "../shared/color.js";
import type { Spacing } from "../shared/spacing.js";
import { createPDFBlob, downloadBlob, requireDocument } from "./browser.js";
import type { PlatformBlob } from "./browser.js";
import { FlowBuilder, SectionBuilder } from "./builders/flow.builder.js";
import { paginate } from "./engine/paginate.js";
import { render } from "./engine/render.js";
import type { PagePlan } from "./engine/types.js";
import { createColumnNode, createResourceCache } from "./model.js";
import type { ColumnNode, PageDefinition, ResourceCache } from "./model.js";
import { resolveTheme } from "./theme.js";
import type { PDFTheme } from "./theme.js";

/** Opciones de `new PDF()`. Todas son opcionales. */
export interface PDFOptions extends PDFDocumentOptions {
  /** Tamaño de página: `"A4"` (por defecto), `"A5"`, `"Letter"`, `"Legal"` o `[ancho, alto]` en puntos. */
  readonly size?: PageSizeName | PageSize;
  /** Página horizontal (apaisada). */
  readonly landscape?: boolean;
  /** Margen en puntos: un número para los cuatro lados o `{ top, right, bottom, left }` (40 por defecto). */
  readonly margin?: Spacing;
  /** Fuente estándar del documento (`"Helvetica"` por defecto). Tiene prioridad sobre `theme.font`. */
  readonly font?: StandardFont;
  /** Tamaño de fuente del documento, en puntos (12 por defecto). Tiene prioridad sobre `theme.fontSize`. */
  readonly fontSize?: number;
  /** Colores, fuente y tamaño para todo el documento, por ejemplo `{ primary: "#16a34a" }`. */
  readonly theme?: PDFTheme;
}

interface Section {
  readonly node: ColumnNode;
  readonly builder: SectionBuilder;
}

interface FileSystem {
  writeFile(path: string, data: Uint8Array): Promise<void>;
}

/**
 * Documento PDF. Los métodos de flujo (`text`, `table`, `image`…) añaden contenido que se pagina solo;
 * `header()`, `footer()` y `columns()` diseñan la página, y `at(x, y)` coloca elementos en una posición exacta.
 *
 * @example
 * const doc = new PDF({ title: "Informe" });
 * doc.heading("Informe mensual");
 * doc.text("Resumen del mes.");
 * await doc.save("informe.pdf");
 */
export class PDF extends FlowBuilder {
  private readonly options: PDFOptions;
  private readonly size: PageSize;
  private readonly style: TextStyle;
  private readonly primary: RGBColor | undefined;
  private headerSection: Section | undefined;
  private footerSection: Section | undefined;

  constructor(options: PDFOptions = {}) {
    super(createColumnNode(), createResourceCache());
    if (typeof options !== "object" || options === null) throw new TypeError("Las opciones de PDF deben ser un objeto.");
    for (const key of METADATA_KEYS) if (options[key] !== undefined) requireString(options[key], `La opción ${key}`);
    if (options.landscape !== undefined) requireBoolean(options.landscape, "La opción landscape");
    if (options.compress !== undefined) requireBoolean(options.compress, "La opción compress");
    this.options = { ...options };
    this.size = resolveSize(options.size ?? "A4");
    resolveInsets(options.margin ?? DEFAULT_MARGIN);
    if (options.font !== undefined) validateFont(options.font);
    if (options.fontSize !== undefined) positive(options.fontSize, "El tamaño de fuente");
    const theme = resolveTheme(options.theme);
    this.primary = theme.primary;
    this.style = {
      ...theme.style,
      ...(options.font === undefined ? {} : { font: options.font }),
      ...(options.fontSize === undefined ? {} : { fontSize: options.fontSize }),
    };
  }

  /**
   * Encabezado que se repite en todas las páginas. Varias llamadas añaden elementos al mismo encabezado.
   *
   * @example
   * doc.header().text("Mi empresa").bold();
   */
  header(): SectionBuilder {
    this.headerSection ??= createSection(this.cache);
    return this.headerSection.builder;
  }

  /**
   * Pie que se repite en todas las páginas y admite `pageNumber()`. Varias llamadas añaden elementos al mismo pie.
   *
   * @example
   * doc.footer().pageNumber().alignCenter();
   */
  footer(): SectionBuilder {
    this.footerSection ??= createSection(this.cache);
    return this.footerSection.builder;
  }

  /**
   * Coloca un elemento en la página actual del flujo, en puntos desde la esquina superior izquierda.
   * No ocupa espacio: lo que sigue continúa donde estaba.
   *
   * @example
   * doc.at(400, 60).text("BORRADOR").bold();
   */
  at(x: number, y: number): PositionBuilder {
    return new PositionBuilder(placed => { this.node.children.push(placed); }, this.cache, x, y);
  }

  /** Número de páginas que tendrá el documento con el contenido actual. */
  get pageCount(): number { return this.plan().length; }

  /** Genera el archivo PDF como bytes. Puedes llamarlo varias veces; el documento no cambia. */
  toBytes(): OutputBytes {
    return render(this.plan(), this.options).toBytes();
  }

  /**
   * Genera el PDF como `Blob`, para previsualizarlo o enviarlo a un servidor. Funciona en el navegador y en Node.js.
   *
   * @example
   * iframe.src = URL.createObjectURL(doc.toBlob());
   */
  toBlob(): PlatformBlob {
    return createPDFBlob(this.toBytes());
  }

  /**
   * Descarga el PDF con ese nombre de archivo. Solo está disponible en el navegador; en Node.js usa `save()`.
   *
   * @example
   * await doc.download("informe.pdf");
   */
  async download(name: string): Promise<void> {
    if (typeof name !== "string" || !name.trim()) throw new TypeError("download() necesita el nombre del archivo.");
    const document = requireDocument();
    downloadBlob(document, this.toBlob(), name);
  }

  /**
   * Guarda el PDF en disco; la carpeta de destino debe existir. Solo está disponible en Node.js; en el navegador
   * usa `download()`.
   *
   * @example
   * await doc.save("salida/informe.pdf");
   */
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
      primary: this.primary,
      header: this.headerSection?.node,
      content: this.node,
      footer: this.footerSection?.node,
    };
    return paginate(definition, "documento");
  }
}

function createSection(cache: ResourceCache): Section {
  const node = createColumnNode();
  return { node, builder: new SectionBuilder(node, cache) };
}

function resolveSize(value: PageSizeName | PageSize): PageSize {
  if (typeof value === "string") {
    if (!Object.hasOwn(PageSizes, value)) {
      throw new RangeError(`Tamaño de página desconocido: "${value}". Usa ${Object.keys(PageSizes).join(", ")} o [ancho, alto].`);
    }
    return PageSizes[value];
  }
  if (!Array.isArray(value) || value.length !== 2) throw new TypeError("El tamaño de página debe ser un nombre o [ancho, alto].");
  validatePageSize(value[0], value[1]);
  return value;
}
