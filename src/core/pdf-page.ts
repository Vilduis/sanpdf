import type { QRMatrix } from "../features/qr-code/qr-encoder.js";
import { BLACK, colorOperator } from "../shared/color.js";
import type { Color } from "../shared/color.js";
import type { ImageOptions, LineOptions, LinkOptions, QRCodeOptions, RectangleOptions, TextOptions } from "./drawing-options.js";
import { encodeWinAnsi } from "../features/text/fonts/win-ansi.js";
import { validateFont } from "../features/text/fonts/standard-fonts.js";
import type { StandardFont } from "../features/text/fonts/standard-fonts.js";
import type { PDFImage } from "../features/image/pdf-image.js";
import type { PDFForm } from "./pdf-form.js";
import { ByteWriter } from "../shared/byte-writer.js";
import { toHex } from "../shared/encoding.js";
import { normalizeURL } from "./url.js";
import { QUIET_ZONE_MODULES } from "../shared/defaults.js";
import { coordinates, pdfNumber, positive } from "../shared/numbers.js";
import { layoutTextBox } from "../features/text/layout/text-box.js";
import type { TextBoxOptions } from "../features/text/layout/text-box.js";

interface PageLink {
  readonly rect: readonly [number, number, number, number];
  readonly url: string;
}

export class PDFPage {
  private readonly commands: string[] = [];
  private readonly fonts = new Map<StandardFont, string>();
  private readonly images = new Map<PDFImage, string>();
  private readonly forms = new Map<PDFForm, string>();
  private readonly links: PageLink[] = [];

  constructor(readonly width: number, readonly height: number) {}

  drawText(text: string, options: TextOptions): this {
    const { x, y } = coordinates(options.x, options.y);
    const size = positive(options.size, "El tamaño de fuente");
    validateFont(options.font);
    this.writeText([{ bytes: encodeWinAnsi(text), x, baseline: y }], options.font, size, options.color);
    return this;
  }

  drawTextBox(text: string, options: TextBoxOptions): void {
    const layout = layoutTextBox(text, options);
    this.writeText(layout.lines.map((line) => ({ bytes: encodeWinAnsi(line.text), x: line.x, baseline: line.baseline })),
      layout.font, layout.size, options.color ?? BLACK);
  }

  private writeText(lines: readonly { bytes: Uint8Array; x: number; baseline: number }[],
    font: StandardFont, size: number, textColor: Color): void {
    const color = colorOperator(textColor);
    if (lines.length === 0) return;
    const resource = this.fonts.get(font) ?? `F${this.fonts.size + 1}`;
    const commands = ["q", "BT", `/${resource} ${pdfNumber(size)} Tf`, color];
    lines.forEach((line) => {
      commands.push(`1 0 0 1 ${pdfNumber(line.x)} ${pdfNumber(this.height - line.baseline)} Tm`, `<${toHex(line.bytes)}> Tj`);
    });
    commands.push("ET", "Q");
    this.fonts.set(font, resource);
    this.commands.push(commands.join("\n"));
  }

  drawLine(options: LineOptions): this {
    const width = positive(options.width, "El grosor de línea");
    const commands = ["q", colorOperator(options.color, true), `${pdfNumber(width)} w`,
      `${pdfNumber(options.start.x)} ${pdfNumber(this.height - options.start.y)} m`,
      `${pdfNumber(options.end.x)} ${pdfNumber(this.height - options.end.y)} l`, "S", "Q"];
    this.commands.push(commands.join("\n"));
    return this;
  }

  drawRectangle(options: RectangleOptions): this {
    positive(options.width, "El ancho del rectángulo");
    positive(options.height, "El alto del rectángulo");
    const borderWidth = positive(options.borderWidth, "El grosor del borde");
    const fill = options.fillColor;
    const border = options.borderColor;
    if (fill === undefined && border === undefined) throw new TypeError("Un rectángulo necesita relleno o borde.");
    const commands = ["q"];
    if (fill !== undefined) commands.push(colorOperator(fill));
    if (border !== undefined) commands.push(colorOperator(border, true), `${pdfNumber(borderWidth)} w`);
    commands.push(`${pdfNumber(options.x)} ${pdfNumber(this.height - options.y - options.height)} ${pdfNumber(options.width)} ${pdfNumber(options.height)} re`,
      fill !== undefined ? (border !== undefined ? "B" : "f") : "S", "Q");
    this.commands.push(commands.join("\n"));
    return this;
  }

  drawImage(image: PDFImage, options: ImageOptions): this {
    const { x, y } = coordinates(options.x, options.y);
    const width = positive(options.width, "El ancho de la imagen");
    const height = positive(options.height, "El alto de la imagen");
    const resource = this.images.get(image) ?? `Im${this.images.size + 1}`;
    const matrix = orientationMatrix(image.orientation, x, this.height - y - height, width, height);
    const command = ["q", `${matrix.map(pdfNumber).join(" ")} cm`, `/${resource} Do`, "Q"].join("\n");
    this.images.set(image, resource);
    this.commands.push(command);
    return this;
  }

  drawForm(form: PDFForm, options: ImageOptions): this {
    const { x, y } = coordinates(options.x, options.y);
    const width = positive(options.width, "El ancho del SVG");
    const height = positive(options.height, "El alto del SVG");
    const resource = this.forms.get(form) ?? `Fm${this.forms.size + 1}`;
    const matrix = [width / form.width, 0, 0, height / form.height, x, this.height - y - height];
    const command = ["q", `${matrix.map(pdfNumber).join(" ")} cm`, `/${resource} Do`, "Q"].join("\n");
    this.forms.set(form, resource);
    this.commands.push(command);
    return this;
  }

  drawQRCode({ size: count, modules }: QRMatrix, options: QRCodeOptions): this {
    const { x, y } = coordinates(options.x, options.y);
    const size = positive(options.size, "El tamaño del código QR");
    const color = colorOperator(options.color);
    const module = size / (count + QUIET_ZONE_MODULES * 2);
    const commands = ["q", color];
    modules.forEach((row, rowIndex) => {
      for (let column = 0; column < count;) {
        if (!row[column]) { column++; continue; }
        const start = column;
        while (column < count && row[column]) column++;
        const left = x + (QUIET_ZONE_MODULES + start) * module;
        const top = y + (QUIET_ZONE_MODULES + rowIndex) * module;
        commands.push(`${pdfNumber(left)} ${pdfNumber(this.height - top - module)} ${pdfNumber((column - start) * module)} ${pdfNumber(module)} re`);
      }
    });
    commands.push("f", "Q");
    this.commands.push(commands.join("\n"));
    return this;
  }

  addLink(options: LinkOptions): this {
    const { x, y } = coordinates(options.x, options.y);
    const width = positive(options.width, "El ancho del enlace");
    const height = positive(options.height, "El alto del enlace");
    this.links.push({ rect: [x, this.height - y - height, x + width, this.height - y], url: normalizeURL(options.url) });
    return this;
  }

  snapshot(): {
    content: Uint8Array;
    fonts: ReadonlyMap<StandardFont, string>;
    images: ReadonlyMap<PDFImage, string>;
    forms: ReadonlyMap<PDFForm, string>;
    links: readonly PageLink[];
  } {
    const writer = new ByteWriter();
    writer.writeAscii(this.commands.length ? this.commands.join("\n") + "\n" : "");
    return { content: writer.toBytes(), fonts: new Map(this.fonts), images: new Map(this.images), forms: new Map(this.forms), links: [...this.links] };
  }
}

function orientationMatrix(orientation: number, x: number, y: number, width: number, height: number): readonly number[] {
  switch (orientation) {
    case 2: return [-width, 0, 0, height, x + width, y];
    case 3: return [-width, 0, 0, -height, x + width, y + height];
    case 4: return [width, 0, 0, -height, x, y + height];
    case 5: return [0, -height, -width, 0, x + width, y + height];
    case 6: return [0, -height, width, 0, x, y + height];
    case 7: return [0, height, width, 0, x, y];
    case 8: return [0, height, -width, 0, x + width, y];
    default: return [width, 0, 0, height, x, y];
  }
}
