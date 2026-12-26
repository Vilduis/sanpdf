import { PDFDocument } from "../../core/pdf-document.js";
import type { PDFDocumentOptions } from "../../core/pdf-document.js";
import type { PDFPage } from "../../core/pdf-page.js";
import { textColor, textOptions } from "../../features/text/text-style.js";
import { assertNever } from "../../shared/assert.js";
import type { Command, PagePlan } from "./types.js";

interface PageContext {
  readonly document: PDFDocument;
  readonly page: PDFPage;
  readonly pageNumber: number;
  readonly pageCount: number;
}

export function render(pages: readonly PagePlan[], metadata: PDFDocumentOptions): PDFDocument {
  const document = new PDFDocument(metadata);
  pages.forEach((plan, index) => {
    const page = document.addPage([plan.width, plan.height]);
    const context: PageContext = { document, page, pageNumber: index + 1, pageCount: pages.length };
    for (const command of plan.commands) draw(command, context);
  });
  return document;
}

function draw(command: Command, { document, page, pageNumber, pageCount }: PageContext): void {
  switch (command.kind) {
    case "text":
      page.drawText(command.text, { x: command.x, y: command.y, font: command.font, size: command.size, color: command.color });
      return;
    case "rectangle":
      page.drawRectangle({
        x: command.x, y: command.y, width: command.width, height: command.height, borderWidth: command.borderWidth,
        ...(command.fill ? { fillColor: command.fill } : {}),
        ...(command.border ? { borderColor: command.border } : {}),
      });
      return;
    case "line":
      page.drawLine({ start: { x: command.x, y: command.y }, end: { x: command.x + command.dx, y: command.y + command.dy },
        width: command.thickness, color: command.color });
      return;
    case "image":
      page.drawImage(command.image, { x: command.x, y: command.y, width: command.width, height: command.height });
      return;
    case "form":
      page.drawForm(command.form, { x: command.x, y: command.y, width: command.width, height: command.height });
      return;
    case "qr":
      page.drawQRCode(command.matrix, { x: command.x, y: command.y, size: command.size, color: command.color });
      return;
    case "link":
      page.addLink({ x: command.x, y: command.y, width: command.width, height: command.height, url: command.url });
      return;
    case "bookmark":
      document.addBookmark(command.title, page, command.y);
      return;
    case "number": {
      const text = command.format.replaceAll("{page}", String(pageNumber)).replaceAll("{pages}", String(pageCount));
      page.drawTextBox(text, {
        ...textOptions(command.style, command.width), x: command.x, y: command.y,
        height: command.height, color: textColor(command.style),
      });
      return;
    }
    default:
      assertNever(command, "Comando de dibujo desconocido");
  }
}
