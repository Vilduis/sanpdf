import { deflate } from "../shared/zlib.js";
import type { StandardFont } from "../features/text/fonts/standard-fonts.js";
import type { ImageStream, PDFImage } from "../features/image/pdf-image.js";
import { asciiBytes, utf16be } from "../shared/encoding.js";
import { finite } from "../shared/numbers.js";
import type { OutputBytes } from "../shared/byte-writer.js";
import { writePDF } from "./pdf-writer.js";
import { ObjectRegistry } from "./object-registry.js";
import type { PageSize } from "./page-sizes.js";
import { PDFDictionary, PDFStream, PDFString, pdfName } from "./objects.js";
import type { PDFReference, PDFValue } from "./objects.js";
import { PDFPage } from "./pdf-page.js";
import type { FormGraphicsState, PDFForm } from "./pdf-form.js";

const METADATA_FIELDS = {
  title: "Title",
  author: "Author",
  subject: "Subject",
  keywords: "Keywords",
  creator: "Creator",
} as const;

type MetadataKey = keyof typeof METADATA_FIELDS;

export const METADATA_KEYS: readonly MetadataKey[] = Object.keys(METADATA_FIELDS) as MetadataKey[];

const PRODUCER = "SanPDF";

export interface PDFDocumentOptions {
  /** Título del documento, visible en las propiedades del visor. */
  readonly title?: string;
  /** Autor del documento. */
  readonly author?: string;
  /** Asunto o descripción breve del documento. */
  readonly subject?: string;
  /** Palabras clave separadas por comas. */
  readonly keywords?: string;
  /** Aplicación que creó el contenido original. */
  readonly creator?: string;
  /** Comprime el contenido de las páginas para reducir el tamaño del archivo (`true` por defecto). */
  readonly compress?: boolean;
}

interface Bookmark {
  readonly title: string;
  readonly page: PDFPage;
  readonly y: number;
}

class Serializer {
  private readonly registry = new ObjectRegistry();
  private readonly fonts = new Map<StandardFont, PDFReference>();
  private readonly images = new Map<PDFImage, PDFReference>();
  private readonly forms = new Map<PDFForm, PDFReference>();
  private readonly pages = new Map<PDFPage, PDFReference>();
  private readonly catalog = this.registry.reserve();
  private readonly pageTree = this.registry.reserve();

  constructor(private readonly compress: boolean) {}

  writePages(pages: readonly PDFPage[]): void {
    const kids = pages.map(page => {
      const reference = this.writePage(page);
      this.pages.set(page, reference);
      return reference;
    });
    this.registry.set(this.pageTree, new PDFDictionary({ Type: pdfName("Pages"), Kids: kids, Count: kids.length }));
  }

  finish(bookmarks: readonly Bookmark[], metadata: Readonly<Partial<Record<MetadataKey, string>>>): OutputBytes {
    const catalogEntries: Record<string, PDFValue> = { Type: pdfName("Catalog"), Pages: this.pageTree };
    if (bookmarks.length) {
      catalogEntries.Outlines = this.writeOutlines(bookmarks);
      catalogEntries.PageMode = pdfName("UseOutlines");
    }
    this.registry.set(this.catalog, new PDFDictionary(catalogEntries));
    return writePDF(this.registry, this.catalog, this.registry.add(new PDFDictionary(infoEntries(metadata))));
  }

  private writePage(page: PDFPage): PDFReference {
    const snapshot = page.snapshot();
    const fontResources: Record<string, PDFValue> = {};
    for (const [font, resource] of snapshot.fonts) fontResources[resource] = this.fontReference(font);
    const resources: Record<string, PDFValue> = { Font: new PDFDictionary(fontResources) };
    if (snapshot.images.size || snapshot.forms.size) {
      const objects: Record<string, PDFValue> = {};
      for (const [image, resource] of snapshot.images) objects[resource] = this.imageReference(image);
      for (const [form, resource] of snapshot.forms) objects[resource] = this.formReference(form);
      resources.XObject = new PDFDictionary(objects);
    }
    const entries: Record<string, PDFValue> = {
      Type: pdfName("Page"), Parent: this.pageTree,
      MediaBox: [0, 0, page.width, page.height],
      Resources: new PDFDictionary(resources),
      Contents: this.registry.add(this.contentStream(snapshot.content)),
    };
    if (snapshot.links.length) {
      entries.Annots = snapshot.links.map(link => new PDFDictionary({
        Type: pdfName("Annot"), Subtype: pdfName("Link"), Rect: link.rect, Border: [0, 0, 0],
        A: new PDFDictionary({ S: pdfName("URI"), URI: new PDFString(asciiBytes(link.url)) }),
      }));
    }
    return this.registry.add(new PDFDictionary(entries));
  }

  private contentStream(content: Uint8Array, entries: Record<string, PDFValue> = {}): PDFStream {
    return this.compress
      ? new PDFStream(deflate(content), new PDFDictionary({ ...entries, Filter: pdfName("FlateDecode") }))
      : new PDFStream(content, new PDFDictionary(entries));
  }

  private formReference(form: PDFForm): PDFReference {
    let reference = this.forms.get(form);
    if (!reference) {
      const entries: Record<string, PDFValue> = {
        Type: pdfName("XObject"), Subtype: pdfName("Form"), BBox: [0, 0, form.width, form.height],
        Resources: this.formResources(form),
      };
      if (form.group) {
        entries.Group = new PDFDictionary({ S: pdfName("Transparency"), CS: pdfName(form.group), I: true });
      }
      reference = this.registry.add(this.contentStream(asciiBytes(form.content), entries));
      this.forms.set(form, reference);
    }
    return reference;
  }

  private formResources(form: PDFForm): PDFDictionary {
    const resources: Record<string, PDFValue> = {};
    const add = (category: string, entries: readonly (readonly [string, PDFValue])[]) => {
      if (entries.length) resources[category] = new PDFDictionary(Object.fromEntries(entries));
    };
    add("Font", [...form.fonts].map(([font, name]) => [name, this.fontReference(font)] as const));
    add("ExtGState", [...form.graphicsStates].map(([name, state]) => [name, this.graphicsState(state)] as const));
    add("Pattern", [...form.patterns]);
    add("XObject", [...form.forms].map(([child, name]) => [name, this.formReference(child)] as const));
    return new PDFDictionary(resources);
  }

  private graphicsState({ alpha, mask }: FormGraphicsState): PDFDictionary {
    const entries: Record<string, PDFValue> = { Type: pdfName("ExtGState"), ca: alpha, CA: alpha };
    if (mask) {
      entries.SMask = new PDFDictionary({ Type: pdfName("Mask"), S: pdfName("Luminosity"), G: this.formReference(mask) });
    }
    return new PDFDictionary(entries);
  }

  private fontReference(font: StandardFont): PDFReference {
    let reference = this.fonts.get(font);
    if (!reference) {
      reference = this.registry.add(new PDFDictionary({
        Type: pdfName("Font"), Subtype: pdfName("Type1"),
        BaseFont: pdfName(font), Encoding: pdfName("WinAnsiEncoding"),
      }));
      this.fonts.set(font, reference);
    }
    return reference;
  }

  private imageReference(image: PDFImage): PDFReference {
    let reference = this.images.get(image);
    if (!reference) {
      const mask = image.mask ? { SMask: this.imageStream(image.mask) } : {};
      reference = this.imageStream(image.stream, mask);
      this.images.set(image, reference);
    }
    return reference;
  }

  private imageStream(value: ImageStream, extra: Record<string, PDFValue> = {}): PDFReference {
    return this.registry.add(new PDFStream(value.data, new PDFDictionary({ ...value.entries, ...extra })));
  }

  private writeOutlines(bookmarks: readonly Bookmark[]): PDFReference {
    const outlines = this.registry.reserve();
    const items = bookmarks.map(() => this.registry.reserve());
    bookmarks.forEach((bookmark, index) => {
      const entries: Record<string, PDFValue> = {
        Title: new PDFString(utf16be(bookmark.title)), Parent: outlines,
        Dest: [this.pages.get(bookmark.page)!, pdfName("XYZ"), 0, bookmark.page.height - bookmark.y, null],
      };
      const previous = items[index - 1];
      const next = items[index + 1];
      if (previous) entries.Prev = previous;
      if (next) entries.Next = next;
      this.registry.set(items[index]!, new PDFDictionary(entries));
    });
    this.registry.set(outlines, new PDFDictionary({
      Type: pdfName("Outlines"), First: items[0]!, Last: items.at(-1)!, Count: items.length,
    }));
    return outlines;
  }
}

function infoEntries(metadata: Readonly<Partial<Record<MetadataKey, string>>>): Record<string, PDFValue> {
  const info: Record<string, PDFValue> = { Producer: new PDFString(utf16be(PRODUCER)) };
  for (const key of METADATA_KEYS) {
    const value = metadata[key];
    if (value !== undefined) info[METADATA_FIELDS[key]] = new PDFString(utf16be(value));
  }
  return info;
}

export class PDFDocument {
  private readonly pages: PDFPage[] = [];
  private readonly bookmarks: Bookmark[] = [];
  private readonly metadata: PDFDocumentOptions;

  constructor(options: PDFDocumentOptions = {}) {
    this.metadata = { ...options };
  }

  addPage(size: PageSize): PDFPage {
    const page = new PDFPage(size[0], size[1]);
    this.pages.push(page);
    return page;
  }

  addBookmark(title: string, page: PDFPage, y: number): this {
    if (typeof title !== "string" || !title.trim()) throw new Error("El marcador necesita un título.");
    utf16be(title);
    this.bookmarks.push({ title, page, y: finite(y, "La posición del marcador") });
    return this;
  }

  toBytes(): OutputBytes {
    const serializer = new Serializer(this.metadata.compress ?? true);
    serializer.writePages(this.pages);
    return serializer.finish(this.bookmarks, this.metadata);
  }
}
