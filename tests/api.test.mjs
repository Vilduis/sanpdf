import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import jsQR from "jsqr";
import { PDF, LayoutError } from "sanpdf";
import { layoutText } from "./helpers/internal.mjs";
import { readPages, renderPage, withPDF } from "./helpers/reader.mjs";

const jpeg = new Uint8Array(readFileSync(new URL("./fixtures/rojo-azul.jpg", import.meta.url)));
const latin1 = bytes => Buffer.from(bytes).toString("latin1");
const near = (actual, expected, tolerance = 40) => actual.every((value, index) => Math.abs(value - expected[index]) <= tolerance);

const find = (page, text) => page.items.find(item => item.str === text);

test("heading: negrita con tamaño por nivel y nivel validado", async () => {
  const doc = new PDF({ size: [400, 300], margin: 20 });
  doc.heading("Uno");
  doc.heading("Dos", 2);
  doc.heading("Tres", 3);
  doc.text("Normal");
  const [page] = await readPages(doc.toBytes());
  assert.deepEqual(["Uno", "Dos", "Tres", "Normal"].map(text => find(page, text).height), [20, 16, 13, 12]);
  assert.notEqual(find(page, "Uno").fontName, find(page, "Normal").fontName);
  for (const level of [0, 4, 1.5, NaN]) assert.throws(() => new PDF().heading("x", level), /nivel del título/);
  // Un título admite los mismos refinamientos que un texto.
  const colored = new PDF();
  colored.heading("Azul", 2).color("#1F4788").alignCenter();
  assert.equal(colored.pageCount, 1);
});

test("table variádica: cabecera opcional, números como celdas y validación", async () => {
  const doc = new PDF({ size: [400, 300], margin: 20 });
  doc.table("Producto", "Cantidad", "Precio").widths("*", 80, 80).alignColumns(undefined, "right", "right")
    .row("Cable", 3, 12.5)
    .row("Mouse", 0, -4)
    .footerRow("Total", 3, 8.5);
  doc.table().widths("*", "*").row(1, 2);
  const [page] = await readPages(doc.toBytes());
  for (const text of ["Producto", "Cable", "3", "12.5", "0", "-4", "8.5"]) assert.ok(find(page, text), `falta ${text}`);
  assert.ok(find(page, "Producto").transform[5] > find(page, "Cable").transform[5]);
  assert.throws(() => new PDF().table().row(NaN), /número finito/);
  assert.throws(() => new PDF().table().row(Infinity), /número finito/);
  assert.throws(() => new PDF().table().row(null), /texto, un número/);
  assert.throws(() => new PDF().table("A", undefined), /texto, un número/);
});

test("columns: devuelve un arreglo, admite anidar y valida los anchos", async () => {
  const doc = new PDF({ size: [400, 300], margin: 20 });
  const columns = doc.columns(100, "*", { weight: 1 });
  assert.equal(columns.length, 3);
  const [left, middle] = columns;
  left.text("Izquierda");
  middle.text("Centro");
  columns[2].text("Derecha");
  const [top, bottom] = middle.columns("*", "*");
  top.text("Arriba");
  bottom.text("Abajo").alignRight();
  const [page] = await readPages(doc.toBytes());
  const x = text => find(page, text).transform[4];
  assert.ok(Math.abs(x("Izquierda") - 20) < 1, "dentro del margen (más el hueco lateral del glifo)");
  assert.ok(x("Centro") > x("Izquierda") + 100 && x("Derecha") > x("Centro"));
  assert.ok(Math.abs(x("Arriba") - x("Centro")) < 1, "la columna anidada empieza donde su padre");
  assert.ok(x("Abajo") > x("Arriba"));
  assert.throws(() => doc.columns(), /al menos un ancho/);
  const invalid = new PDF();
  invalid.columns(0)[0].text("x");
  assert.throws(() => invalid.toBytes(), /ancho de columna/);
});

test("header() y footer(): admiten varios elementos y se repiten en cada página", async () => {
  const doc = new PDF({ size: [300, 250], margin: 20 });
  doc.header().text("Empresa").bold();
  doc.header().text("Reporte mensual");
  doc.footer().text("Confidencial");
  doc.footer().pageNumber("{page}/{pages}").alignRight();
  assert.equal(doc.header(), doc.header(), "siempre el mismo encabezado");
  for (let i = 1; i <= 30; i++) doc.text(`Línea ${i}`);
  const pages = await readPages(doc.toBytes());
  assert.ok(pages.length > 1);
  pages.forEach((page, index) => {
    assert.match(page.text, /Empresa.*Reporte mensual/);
    assert.match(page.text, new RegExp(`Confidencial.*${index + 1}/${pages.length}`));
    assert.ok(find(page, "Empresa").transform[5] > find(page, "Reporte mensual").transform[5]);
    assert.ok(find(page, "Confidencial").transform[5] < find(page, "Reporte mensual").transform[5]);
  });
  // Un encabezado vacío no reserva espacio.
  const bare = new PDF({ size: [300, 250], margin: 20 });
  bare.header();
  bare.text("A");
  const reference = new PDF({ size: [300, 250], margin: 20 });
  reference.text("A");
  assert.deepEqual((await readPages(bare.toBytes()))[0].items[0].transform, (await readPages(reference.toBytes()))[0].items[0].transform);
});

test("at(): no mueve el flujo y coloca texto en coordenadas de página", async () => {
  const build = withMarks => {
    const doc = new PDF({ size: [300, 300], margin: 20 });
    doc.text("Primero");
    if (withMarks) {
      doc.at(150, 200).text("Marca libre").bold();
      doc.at(10, 240).text("Caja ajustada de texto largo", { width: 80 }).alignRight();
    }
    doc.text("Segundo");
    return doc;
  };
  const [plain] = await readPages(build(false).toBytes());
  const [marked] = await readPages(build(true).toBytes());
  assert.deepEqual(find(marked, "Segundo").transform, find(plain, "Segundo").transform);
  assert.ok(Math.abs(find(marked, "Marca libre").transform[4] - 150) < 1);
  const { ascent } = layoutText("Marca libre", { width: 14400, size: 12, font: "Helvetica-Bold" });
  assert.ok(Math.abs(marked.height - find(marked, "Marca libre").transform[5] - (200 + ascent)) < 0.01);
  // La caja con ancho ajusta las líneas dentro de 80 pt y alinea a la derecha.
  const boxed = marked.items.filter(item => /Caja|ajustada|texto|largo/.test(item.str));
  assert.ok(boxed.length >= 2);
  for (const item of boxed) assert.ok(item.transform[4] >= 10 - 1e-6 && item.transform[4] + item.width <= 90 + 1e-6);
});

test("at(): usa la página donde está el flujo en ese momento", async () => {
  const doc = new PDF({ size: [300, 200], margin: 20 });
  doc.at(50, 30).text("SELLO-INICIAL").fontSize(9);
  for (let i = 1; i <= 30; i++) doc.text(`Fila ${i}`);
  doc.at(50, 30).text("SELLO-FINAL").fontSize(9);
  const pages = await readPages(doc.toBytes());
  assert.ok(pages.length > 2);
  assert.ok(pages[0].text.includes("SELLO-INICIAL"));
  assert.ok(!pages[0].text.includes("SELLO-FINAL"));
  assert.ok(pages.at(-1).text.includes("SELLO-FINAL"));
  assert.equal(pages.map(page => page.text).join(" ").split("SELLO-FINAL").length - 1, 1);
  assert.ok(Math.abs(find(pages.at(-1), "SELLO-FINAL").transform[4] - 50) < 1);
  // Tras un salto, lo colocado pertenece a la página nueva.
  const broken = new PDF({ size: [300, 200] });
  broken.text("Uno");
  broken.pageBreak();
  broken.at(40, 40).text("En la dos");
  const [first, second] = await readPages(broken.toBytes());
  assert.ok(!first.text.includes("En la dos"));
  assert.ok(second.text.includes("En la dos"));
  // Un documento solo con elementos colocados genera su página.
  const only = new PDF({ size: [300, 200] });
  only.at(10, 10).text("Solo colocado");
  assert.equal(only.pageCount, 1);
});

test("at(): caja, línea, QR e imagen se dibujan donde se indica", async () => {
  const content = "https://example.com/colocado";
  const doc = new PDF({ size: [300, 300], margin: 0 });
  doc.at(10, 10).box(60, 40).fill("#00AA00");
  doc.at(100, 10).box(60, 40).border("#FF0000", 4);
  doc.at(10, 80).line(150, 80).color("#0000FF").thickness(6);
  doc.at(10, 100).image(jpeg).width(64);
  doc.at(100, 100).qr(content).size(120).errorCorrection("Q");
  const bytes = doc.toBytes();
  const image = await renderPage(bytes, 1, 3);
  assert.ok(near(image.pixel(40, 30), [0, 170, 0], 10), `caja ${image.pixel(40, 30)}`);
  assert.ok(near(image.pixel(130, 30), [255, 255, 255], 2), "la caja solo con borde queda vacía");
  assert.ok(near(image.pixel(100, 30), [255, 0, 0], 40), "borde rojo");
  assert.ok(near(image.pixel(80, 80), [0, 0, 255], 10), `línea ${image.pixel(80, 80)}`);
  assert.ok(near(image.pixel(20, 110), [230, 20, 20], 40), `imagen izquierda ${image.pixel(20, 110)}`);
  assert.ok(near(image.pixel(70, 110), [20, 20, 230], 40), `imagen derecha ${image.pixel(70, 110)}`);
  assert.equal(jsQR(image.data, image.width, image.height)?.data, content);
  // Una línea diagonal se orienta de (x, y) a (x2, y2).
  const diagonal = new PDF({ size: [200, 200], margin: 0 });
  diagonal.at(20, 20).line(180, 180).thickness(8);
  const { pixel } = await renderPage(diagonal.toBytes());
  assert.ok(near(pixel(100, 100), [0, 0, 0], 40), "centro de la diagonal");
  assert.ok(near(pixel(160, 40), [255, 255, 255], 2), "fuera de la diagonal");
});

test("at(): valida coordenadas y tamaños", () => {
  assert.throws(() => new PDF().at(Infinity, 0), /finito/);
  assert.throws(() => new PDF().at(0, NaN), /finito/);
  const checks = [
    doc => doc.at(0, 0).text("x", { width: 0 }),
    doc => doc.at(0, 0).qr("x").size(-1),
    doc => doc.at(0, 0).image(jpeg).width(0),
    doc => doc.at(0, 0).box(10, 0),
    doc => doc.at(0, 0).line(10, 10).thickness(0),
  ];
  for (const build of checks) assert.throws(() => build(new PDF()), RangeError);
});

test("imágenes: los mismos bytes repetidos se incluyen una sola vez", () => {
  const count = bytes => latin1(bytes).split("/Subtype /Image").length - 1;
  const doc = new PDF({ size: [300, 400], margin: 20 });
  doc.image(jpeg).width(50);
  doc.columns("*")[0].image(jpeg).width(50);
  doc.header().image(jpeg).height(10);
  doc.at(200, 200).image(jpeg);
  doc.pageBreak();
  doc.image(jpeg).width(50);
  assert.equal(count(doc.toBytes()), 1);
  // Bytes distintos (aunque sean iguales en contenido) son imágenes distintas.
  const other = new PDF();
  other.image(jpeg).width(50);
  other.image(jpeg.slice()).width(50);
  assert.equal(count(other.toBytes()), 2);
});

test("save(): escribe el archivo en disco y valida la ruta", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sanpdf-"));
  try {
    const doc = new PDF({ title: "Guardado" });
    doc.text("Contenido guardado");
    const path = join(directory, "salida.pdf");
    assert.equal(await doc.save(path), undefined);
    assert.deepEqual(new Uint8Array(await readFile(path)), doc.toBytes());
    await assert.rejects(() => doc.save(""), /ruta del archivo/);
    await assert.rejects(() => doc.save(undefined), /ruta del archivo/);
    // Un documento inválido no deja un archivo a medias.
    const invalid = new PDF();
    invalid.text("x").lineHeight(1);
    const target = join(directory, "invalido.pdf");
    await assert.rejects(() => invalid.save(target), LayoutError);
    await assert.rejects(() => readFile(target), /ENOENT/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("pageCount: refleja el contenido actual sin modificar el documento", () => {
  const doc = new PDF({ size: [200, 150], margin: 20 });
  assert.equal(doc.pageCount, 1);
  for (let i = 0; i < 20; i++) doc.text(`Fila ${i}`);
  const pages = doc.pageCount;
  assert.ok(pages > 1);
  assert.equal(doc.pageCount, pages);
  doc.pageBreak();
  doc.text("Final");
  assert.equal(doc.pageCount, pages + 1);
});
