import assert from "node:assert/strict";
import test from "node:test";
import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { PDF, LayoutError, rgb } from "sanpdf";
import { StandardFonts, layoutText } from "./helpers/internal.mjs";
import { withPDF } from "./helpers/reader.mjs";

const A4 = [595.275591, 841.889764];

test("lector independiente: páginas, fuentes, acentos, metadatos y coordenadas", async () => {
  const doc = new PDF({ title: "Informe español 📄", author: "José Muñoz" });
  const text = "¡Hola! ¿Qué tal? áéíóú ü ñ Ñ € — “PDF” (texto) \\";
  doc.at(40, 60).text(text).fontSize(16);
  doc.at(40, 100).text("Cafe\u0301\r\nSegunda línea").lineHeight(20).font("Helvetica-Bold");
  doc.pageBreak();
  doc.text("Página dos").font("Courier");
  await withPDF(doc.toBytes(), async (pdf) => {
    assert.equal(pdf.numPages, 2);
    const metadata = await pdf.getMetadata();
    assert.equal(metadata.info.Title, "Informe español 📄");
    assert.equal(metadata.info.Author, "José Muñoz");
    assert.equal(metadata.info.PDFFormatVersion, "1.7");
    const first = await pdf.getPage(1);
    assert.deepEqual(first.view, [0, 0, ...A4]);
    const content = await first.getTextContent();
    const items = content.items.filter((item) => "str" in item && item.str.length);
    assert.deepEqual(items.map((item) => item.str), [text, "Café", "Segunda línea"]);
    assert.ok(Math.abs(items[0].transform[4] - 40) < 1, "x del borde izquierdo (más el hueco lateral del glifo)");
    // y es el borde superior del texto: la línea base queda un ascenso más abajo.
    const ascent = layoutText(text, { width: 14400, size: 16 }).ascent;
    assert.ok(Math.abs(items[0].transform[5] - (A4[1] - 60 - ascent)) < 0.000001);
    assert.ok(Math.abs(items[1].transform[5] - items[2].transform[5] - 20) < 0.000001);
    const second = await pdf.getPage(2);
    assert.equal((await second.getTextContent()).items.map((item) => item.str ?? "").join(""), "Página dos");
  });
  await withPDF(new PDF({ size: "Letter" }).toBytes(), async (pdf) => {
    assert.deepEqual((await pdf.getPage(1)).view, [0, 0, 612, 792]);
  });
});

test("xref y longitudes de streams apuntan a bytes exactos", () => {
  const doc = new PDF({ title: "ñ漢字" });
  for (let index = 0; index < 12; index++) {
    if (index) doc.pageBreak();
    doc.text(`Página ${index + 1}: acción`);
  }
  const bytes = doc.toBytes();
  const source = Buffer.from(bytes).toString("latin1");
  assert.equal(source.slice(0, 9), "%PDF-1.7\n");
  assert.ok(source.endsWith("%%EOF\n"));
  const xrefOffset = Number(/startxref\n(\d+)\n%%EOF/.exec(source)[1]);
  assert.equal(source.slice(xrefOffset, xrefOffset + 5), "xref\n");
  const xref = /^xref\n0 (\d+)\n([\s\S]*?)trailer/.exec(source.slice(xrefOffset));
  const entries = xref[2].trimEnd().split("\n");
  assert.equal(entries.length, Number(xref[1]));
  assert.equal(entries[0], "0000000000 65535 f ");
  for (let index = 1; index < entries.length; index++) {
    const offset = Number(entries[index].slice(0, 10));
    assert.ok(source.slice(offset).startsWith(`${index} 0 obj\n`));
  }
  let streamCount = 0;
  for (const match of source.matchAll(/\/Length (\d+)\n>>\nstream\n/g)) {
    const start = match.index + match[0].length;
    const length = Number(match[1]);
    assert.equal(source.slice(start + length, start + length + 10), "\nendstream");
    streamCount++;
  }
  assert.equal(streamCount, 12);
  assert.equal((source.match(/\/BaseFont \/Helvetica\n/g) ?? []).length, 1);
});

test("gráficos interpretables: relleno, borde, línea y estado aislado", async () => {
  const doc = new PDF({ size: [300, 400], margin: 0 });
  doc.at(20, 30).box(100, 50).fill(rgb(1, 0, 0));
  doc.at(140, 30).box(100, 50).border(rgb(0, 0, 1));
  doc.at(20, 100).box(100, 50).fill(rgb(0, 1, 0)).border(rgb(0, 0, 0));
  doc.at(20, 170).line(240, 170).thickness(2);
  await withPDF(doc.toBytes(), async (pdf) => {
    const page = await pdf.getPage(1);
    const operators = await page.getOperatorList();
    assert.equal(operators.fnArray.filter((op) => op === OPS.save).length, 4);
    assert.equal(operators.fnArray.filter((op) => op === OPS.restore).length, 4);
    assert.ok(operators.fnArray.includes(OPS.constructPath));
    assert.equal((await page.getTextContent()).items.length, 0);
  });
});

test("las doce variantes estándar admiten texto español", async () => {
  const doc = new PDF({ margin: 0 });
  Object.values(StandardFonts).forEach((font, index) => {
    doc.at(30, 30 + 25 * index).text(`España ${font}`).font(font);
  });
  await withPDF(doc.toBytes(), async (pdf) => {
    const content = await (await pdf.getPage(1)).getTextContent();
    // Un lector puede fragmentar una línea en varios elementos, especialmente con Courier.
    const lines = new Map();
    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const baseline = item.transform[5];
      lines.set(baseline, (lines.get(baseline) ?? "") + item.str);
    }
    assert.deepEqual([...lines.values()], Object.values(StandardFonts).map((font) => `España ${font}`));
  });
});

test("errores claros y repetibles sin contenido parcial", () => {
  for (const size of [[0, 100], [-1, 100], [Infinity, 100], [100, NaN], [15000, 100]]) {
    assert.throws(() => new PDF({ size }), RangeError);
  }
  const fails = (build, pattern) => {
    const doc = new PDF();
    build(doc);
    assert.throws(() => doc.toBytes(), pattern);
    // El fallo se repite igual y no deja el documento a medias.
    assert.throws(() => doc.toBytes(), pattern);
  };
  fails(doc => doc.text("Correcto\n😀"), /U\+1F600/);
  fails(doc => doc.text("字"), /«字» \(U\+5B57\) no se puede mostrar con las fuentes estándar/);
  fails(doc => doc.text("a\u0007b"), /Carácter de control U\+0007 no admitido\./);
  assert.throws(() => new PDF().at(NaN, 20), RangeError);
  assert.throws(() => new PDF().text("hola").fontSize(0), /mayor que cero/);
  assert.throws(() => new PDF().text("hola").font("Inventada"), /Fuente/);
  assert.throws(() => new PDF().at(0, 0).line(Infinity, 10), /finito/);
  assert.throws(() => new PDF().at(0, 0).box(-1, 10), /mayor que cero/);
  assert.throws(() => new PDF().text("hola").color({ r: 2, g: 0, b: 0 }), /entre 0 y 1/);
  assert.throws(() => rgb(256, 0, 0), RangeError);
  const invalidMetadata = new PDF({ title: "\ud800" });
  assert.throws(() => invalidMetadata.toBytes(), /Unicode inválido/);
});

test("exportación determinista, bytes independientes y páginas vacías válidas", async () => {
  const doc = new PDF();
  const empty = doc.toBytes();
  assert.deepEqual(doc.toBytes(), empty);
  await withPDF(empty, async (pdf) => {
    assert.equal(pdf.numPages, 1);
    assert.deepEqual((await (await pdf.getPage(1)).getTextContent()).items, []);
  });
  doc.text("Después");
  const populated = doc.toBytes();
  assert.notDeepEqual(populated, empty);
  assert.deepEqual(doc.toBytes(), populated);
  populated.fill(0);
  assert.notEqual(doc.toBytes()[0], 0);
  doc.pageBreak();
  doc.text("Otra página");
  await withPDF(doc.toBytes(), async (pdf) => assert.equal(pdf.numPages, 2));
});
