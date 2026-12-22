import assert from "node:assert/strict";
import test from "node:test";
import { PDF, LayoutError } from "sanpdf";
import { readPages, withPDF } from "./helpers/reader.mjs";

const latin1 = bytes => new TextDecoder("latin1").decode(bytes);
const WINANSI_BULLET = "\x95";

/** Textos dibujados (x, y, texto) leídos de un PDF sin comprimir: pdf.js fusiona textos contiguos. */
function textOps(bytes) {
  const pattern = /1 0 0 1 (\S+) (\S+) Tm\n<([0-9A-F]*)> Tj/g;
  return [...latin1(bytes).matchAll(pattern)].map(([, x, y, hex]) => ({
    x: Number(x), y: Number(y),
    text: String.fromCharCode(...(hex.match(/../g) ?? []).map(byte => parseInt(byte, 16))),
  }));
}
const find = (page, text) => page.items.find(item => item.str === text);

test("pageBreak: inicia una página nueva sin crear páginas vacías", async () => {
  const doc = new PDF({ size: "A5" });
  doc.pageBreak(); // al inicio: se ignora
  doc.text("Capítulo 1");
  doc.pageBreak();
  doc.pageBreak(); // seguido: se ignora
  doc.text("Capítulo 2");
  doc.pageBreak(); // al final: no deja una página en blanco
  const pages = await readPages(doc.toBytes());
  assert.deepEqual(pages.map(page => page.text), ["Capítulo 1", "Capítulo 2"]);
});

test("pageBreak: el espacio posterior no ocupa el inicio de la página nueva", async () => {
  const doc = new PDF({ size: [300, 300], margin: 20 });
  doc.gap(40);
  doc.text("A");
  doc.pageBreak();
  doc.text("B");
  const [first, second] = await readPages(doc.toBytes());
  assert.equal(first.text, "A");
  assert.equal(second.text, "B");
  assert.ok(Math.abs(find(first, "A").transform[5] - find(second, "B").transform[5]) < 1e-6);
});

test("pageBreak: error claro en columnas, encabezados y pies", () => {
  const inColumn = new PDF();
  inColumn.columns("*")[0].pageBreak();
  assert.throws(() => inColumn.toBytes(), error => error instanceof LayoutError && /pageBreak\(\)/.test(error.message));
  assert.equal(new PDF().header().pageBreak, undefined);
  assert.equal(new PDF().footer().columns("*")[0].pageBreak, undefined);
});

test("listas: viñetas, numeración y texto alineado con sangría", () => {
  const doc = new PDF({ compress: false, size: [400, 400], margin: 20 });
  doc.list("Manzanas", ["Peras ", { text: "frescas", style: { bold: true } }]);
  doc.list("Primero", "Segundo", "Tercero").ordered();
  doc.list("Noveno", "Décimo").ordered(9).bullet("-").ordered(9);
  doc.list("Guion").bullet("-");
  const ops = textOps(doc.toBytes());
  const op = text => ops.find(item => item.text === text);
  for (const marker of [WINANSI_BULLET, "1.", "2.", "3.", "9.", "10.", "-"]) assert.ok(op(marker), `falta ${marker}`);
  const bullet = op(WINANSI_BULLET);
  const apple = op("Manzanas");
  assert.ok(bullet.x < apple.x);
  assert.equal(bullet.y, apple.y);
  // El texto de una lista numerada empieza en la misma x para 9. y 10.
  assert.equal(op("Noveno").x, op("D\xe9cimo").x);
  // Los números se alinean a la derecha: "9." empieza después que "10.".
  assert.ok(op("9.").x > op("10.").x);
});

test("listas: un elemento largo continúa en otra página y la viñeta solo aparece una vez", async () => {
  const lines = Array.from({ length: 30 }, (_, index) => `Línea ${index + 1}`).join("\n");
  const doc = new PDF({ compress: false, size: [240, 200], margin: 20 });
  doc.list(lines).bullet("*");
  const bytes = doc.toBytes();
  const pages = await readPages(bytes);
  assert.ok(pages.length > 1);
  assert.equal(textOps(bytes).filter(item => item.text === "*").length, 1);
  assert.match(pages.at(-1).text, /Línea 30/);
});

test("listas: errores de sangría y numeración", () => {
  const narrow = new PDF({ size: [100, 200], margin: 20 });
  narrow.list("x").indent(80);
  assert.throws(() => narrow.toBytes(), /sangría/);
  assert.throws(() => new PDF().list("x").ordered(1.5), /entero/);
  assert.throws(() => new PDF().list("x").bullet("  "), /viñeta/);
});

test("tablas: alineación por columna, filas alternadas, fondo de celda y totales", async () => {
  const doc = new PDF({ compress: false, size: [400, 400], margin: 20 });
  doc.table("Producto", "Cant.", "Importe")
    .widths("*", 80, 80).alignColumns(undefined, "center", "right").stripedRows("#EEEEEE")
    .row("Cable", 2, "40.00")
    .row("Mouse", 1, { text: "35.00", fill: "#FFCC00" })
    .row("Teclado", 1, { text: "90.00", style: { align: "left" } })
    .footerRow({ text: "Total", colSpan: 2 }, "165.00").footerFill("#DDEEFF");
  const bytes = doc.toBytes();
  const content = latin1(bytes);
  assert.match(content, /0\.933333 0\.933333 0\.933333 rg/, "fila alternada");
  assert.match(content, /1 0\.8 0 rg/, "fondo de la celda");
  assert.match(content, /0\.866667 0\.933333 1 rg/, "fondo de totales");
  const [page] = await readPages(bytes);
  const columnRight = 20 + (360 - 160) + 80 + 80;
  const amount = find(page, "40.00");
  assert.ok(Math.abs(amount.transform[4] + amount.width - (columnRight - 8)) < 0.5, "importe alineado a la derecha");
  const quantity = find(page, "2");
  const center = 20 + 200 + 40;
  assert.ok(Math.abs(quantity.transform[4] + quantity.width / 2 - center) < 0.5, "cantidad centrada");
  assert.ok(find(page, "90.00").transform[4] < columnRight - 80 + 9, "el estilo de la celda tiene prioridad");
  assert.ok(find(page, "Total").transform[5] < find(page, "Teclado").transform[5], "los totales van al final");
});

test("tablas: los totales se colocan tras el cuerpo aunque haya varias páginas", async () => {
  const doc = new PDF({ size: [300, 300], margin: 20 });
  const table = doc.table("Ítem", "Monto").widths("*", 60);
  for (let i = 1; i <= 40; i++) table.row(`Ítem ${i}`, i);
  table.footerRow("Total", 820);
  const pages = await readPages(doc.toBytes());
  assert.ok(pages.length > 1);
  const text = pages.map(page => page.text).join(" ");
  assert.equal(text.split("Total").length - 1, 1);
  assert.match(pages.at(-1).text, /Ítem 40.*Total\s+820/);
});

test("tablas: alignColumns con más columnas que la tabla produce un error", () => {
  const doc = new PDF();
  doc.table().widths("*").alignColumns("left", "right").row("x");
  assert.throws(() => doc.toBytes(), /alignColumns/);
});

test("bordes: grosor configurable en texto y tablas", () => {
  const doc = new PDF({ compress: false });
  doc.text("Caja").border("#000000", 2);
  doc.table().widths("*").border("#FF0000", 1.5).row("Celda");
  doc.text("Normal").border("#000000");
  const content = latin1(doc.toBytes());
  assert.match(content, /\n2 w\n/);
  assert.match(content, /\n1\.5 w\n/);
  assert.match(content, /\n0\.5 w\n/);
  assert.throws(() => new PDF().text("x").border("#000", 0), /grosor del borde/);
});

test("orientación: landscape en cualquier tamaño y sin cambio si no se indica", async () => {
  const sizes = async options => {
    const doc = new PDF(options);
    doc.text("Texto");
    const [page] = await readPages(doc.toBytes());
    return [Math.round(page.width), Math.round(page.height)];
  };
  assert.deepEqual(await sizes({ size: "A4", landscape: true }), [842, 595]);
  assert.deepEqual(await sizes({ size: [600, 800], landscape: true }), [800, 600]);
  assert.deepEqual(await sizes({ size: [800, 600] }), [800, 600]);
});

test("tablas: headerStyle, footerStyle y headerFill se aplican a cabecera y totales", async () => {
  const build = (header, footer) => {
    const doc = new PDF({ compress: false, size: [400, 300], margin: 20 });
    const table = doc.table("Producto", "Importe").widths("*", 80).row("Cable", "40.00").footerRow("Total", "40.00");
    footer(header(table));
    return doc.toBytes();
  };
  const bytes = build(table => table.headerStyle({ fontSize: 20, color: "#FF0000" }).headerFill("#123456"),
    table => table.footerStyle({ fontSize: 8, italic: true }));
  const content = latin1(bytes);
  assert.match(content, /0\.070588 0\.203922 0\.337255 rg/, "fondo de la cabecera");
  assert.match(content, /1 0 0 rg/, "color del texto de la cabecera");
  const [page] = await readPages(bytes);
  assert.equal(find(page, "Producto").height, 20, "tamaño de la cabecera");
  assert.equal(find(page, "Cable").height, 12, "el cuerpo conserva el tamaño");
  assert.equal(find(page, "Total").height, 8, "tamaño de los totales");
  assert.notEqual(find(page, "Total").fontName, find(page, "Cable").fontName, "totales en cursiva");
  // Sin personalizar: cabecera y totales van en negrita.
  const [plain] = await readPages(build(table => table, table => table));
  assert.notEqual(find(plain, "Producto").fontName, find(plain, "Cable").fontName);
  assert.equal(find(plain, "Producto").height, 12);
});
