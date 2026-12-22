import assert from "node:assert/strict";
import test from "node:test";
import { PDF, LayoutError, rgb } from "sanpdf";
import { readPages, withPDF } from "./helpers/reader.mjs";

test("composición: tabla multipágina repite encabezados sin perder ni duplicar filas", async () => {
  const doc = new PDF({ title: "Inventario", size: [360, 300], margin: 24 });
  doc.header().text("Inventario SanPDF").bold();
  const table = doc.table("Producto", "Cantidad").widths("*", 80);
  for (let i = 1; i <= 40; i++) table.row(`Producto-${i.toString().padStart(3, "0")}`, `${i}`);
  doc.footer().pageNumber().fontSize(9).alignRight();
  const pages = await readPages(doc.toBytes());
  assert.ok(pages.length > 2);
  assert.equal(doc.pageCount, pages.length);
  pages.forEach((page, index) => {
    assert.match(page.text, /Inventario SanPDF/);
    assert.match(page.text, /Producto\s+Cantidad/);
    assert.match(page.text, new RegExp(`Página ${index + 1} de ${pages.length}`));
    for (const item of page.items.filter(item => item.str)) {
      assert.ok(item.transform[4] >= 24 - 1e-5);
      assert.ok(item.transform[4] + item.width <= 336 + 1e-5);
      assert.ok(item.transform[5] >= 24 && item.transform[5] <= 276);
    }
  });
  const text = pages.map(page => page.text).join(" ");
  for (let i = 1; i <= 40; i++) assert.equal(text.split(`Producto-${i.toString().padStart(3, "0")}`).length - 1, 1);
});

test("composición: un párrafo largo se divide conservando todas sus líneas y su orden", async () => {
  const lines = Array.from({ length: 70 }, (_, index) => `Línea-${String(index).padStart(3, "0")}`);
  const doc = new PDF({ size: [240, 240], margin: 20 });
  doc.text(lines.join("\n")).padding(8).fill(rgb(0.9, 0.95, 1));
  const pages = await readPages(doc.toBytes());
  assert.ok(pages.length > 1);
  assert.deepEqual(pages.flatMap(page => page.text.match(/Línea-\d+/g) ?? []), lines);
});

test("composición: columnas, anchos relativos y estilos heredados", async () => {
  const doc = new PDF({ size: [400, 300], margin: 20, font: "Times-Roman", fontSize: 10 });
  const [client, address, total] = doc.columns(100, { weight: 2 }, "*");
  client.text("Cliente").bold();
  client.text("María López").bold();
  address.text("Dirección");
  total.text("TOTAL").alignRight();
  const [page] = await readPages(doc.toBytes());
  const find = text => page.items.find(item => item.str === text);
  assert.ok(find("Cliente").transform[4] >= 20 && find("Cliente").transform[4] < 21);
  // Las columnas se separan 12 pt: 20 + 100 + 12.
  assert.ok(find("Dirección").transform[4] >= 132 && find("Dirección").transform[4] < 133);
  assert.ok(find("TOTAL").transform[4] > 290);
  assert.equal(find("Cliente").height, 10);
  assert.notEqual(find("Cliente").fontName, find("Dirección").fontName);
});

test("composición: keepTogether desplaza el bloque completo a la siguiente página", async () => {
  const doc = new PDF({ size: [260, 200], margin: 20 });
  doc.text(Array(8).fill("Contenido previo").join("\n"));
  doc.text("Bloque unido A\nBloque unido B\nBloque unido C").keepTogether();
  const pages = await readPages(doc.toBytes());
  assert.equal(pages.length, 2);
  assert.doesNotMatch(pages[0].text, /Bloque unido/);
  assert.match(pages[1].text, /Bloque unido A.*Bloque unido B.*Bloque unido C/);
});

test("composición: errores identifican el contenedor y los límites disponibles", () => {
  // Las filas altas se dividen; solo falla si la cabecera no deja sitio ni para una línea.
  const tooTall = new PDF({ size: [240, 200], margin: 20 });
  tooTall.table("Cabecera\n".repeat(9)).widths("*").row("Una línea\n".repeat(30));
  assert.throws(() => tooTall.toBytes(), error => error instanceof LayoutError
    && error.path.includes("row[1]") && /necesita .*disponibles/.test(error.message));
  const mismatched = new PDF();
  mismatched.table().widths("*", "*").row("Solo una celda");
  assert.throws(() => mismatched.toBytes(), /row\[1\].*2 celdas.*1/);
  const invalidWidth = new PDF({ size: [200, 200] });
  invalidWidth.columns(200)[0].text("Muy ancho");
  assert.throws(() => invalidWidth.toBytes(), /más ancho del disponible/);
  assert.throws(() => new PDF({ margin: 500 }).toBytes(), /márgenes/);
  const body = new PDF();
  assert.equal(body.pageNumber, undefined);
  assert.equal(body.columns("*")[0].pageNumber, undefined);
  assert.equal(body.header().pageBreak, undefined);
  assert.equal(typeof body.footer().columns("*", 50)[1].pageNumber, "function");
});

test("composición: el documento es reutilizable y cada exportación es independiente", () => {
  const doc = new PDF({ title: "Reutilizable" });
  doc.text("Original").fontSize(14);
  doc.table("A", "B").widths("*", "*").row(1, 2);
  const first = doc.toBytes();
  assert.deepEqual(doc.toBytes(), first);
  assert.equal(doc.pageCount, 1);
  // Seguir añadiendo contenido cambia solo las exportaciones posteriores.
  doc.text("Añadido");
  assert.notDeepEqual(doc.toBytes(), first);
  const twin = new PDF({ title: "Reutilizable" });
  twin.text("Original").fontSize(14);
  twin.table("A", "B").widths("*", "*").row(1, 2);
  assert.deepEqual(twin.toBytes(), first);
});

test("composición: documento vacío produce una página", () => {
  const blank = new PDF();
  assert.equal(blank.pageCount, 1);
  assert.equal(new TextDecoder().decode(blank.toBytes().subarray(0, 5)), "%PDF-");
});

test("composición: valores no finitos y colores inválidos se rechazan al llamar; el interlineado, con contexto", () => {
  const doc = new PDF();
  assert.throws(() => doc.text("Texto").fontSize(NaN), RangeError);
  assert.throws(() => doc.text("Texto").color({ r: 2, g: 0, b: 0 }), /entre 0 y 1/);
  const tight = new PDF();
  tight.text("Texto").lineHeight(1);
  assert.throws(() => tight.toBytes(), error => error instanceof LayoutError && error.path === "documento.content.column[1]");
});

test("composición: opciones inválidas del documento fallan al crearlo", () => {
  assert.throws(() => new PDF({ size: "A0" }), /Tamaño de página desconocido/);
  assert.throws(() => new PDF({ size: [0, 100] }), /mayor que cero/);
  assert.throws(() => new PDF({ fontSize: -1 }), /mayor que cero/);
  assert.throws(() => new PDF({ font: "Comic" }), /Fuente estándar/);
  assert.throws(() => new PDF({ margin: -4 }), /negativo/);
});

test("composición: filas de altura variable no se superponen ni separan sus celdas", async () => {
  const doc = new PDF({ size: [350, 360], margin: 20 });
  const table = doc.table().widths("*", 60);
  for (let index = 1; index <= 12; index++) {
    const id = String(index).padStart(2, "0");
    table.row(`Inicio${id} ${"contenido variable ".repeat(index % 4 * 3)} Fin${id}`, `ID${id}`);
  }
  const pages = await readPages(doc.toBytes());
  assert.ok(pages.length > 1);
  for (let index = 1; index <= 12; index++) {
    const id = String(index).padStart(2, "0");
    const matches = pages.filter(page => page.text.includes(`Inicio${id}`));
    assert.equal(matches.length, 1);
    const page = matches[0];
    assert.ok(page.text.includes(`Fin${id}`));
    assert.ok(page.text.includes(`ID${id}`));
    const end = page.items.find(item => item.str.includes(`Fin${id}`));
    const next = page.items.find(item => item.str.includes(`Inicio${String(index + 1).padStart(2, "0")}`));
    if (next) assert.ok(end.transform[5] - next.transform[5] > 12, "separación vertical de filas");
  }
});

test("composición: tabla comienza con su primera fila y encabezado juntos", async () => {
  const doc = new PDF({ size: [260, 200], margin: 20 });
  doc.text(Array(7).fill("Texto previo").join("\n"));
  doc.table("Cabecera única").widths("*").row("Primera fila");
  const pages = await readPages(doc.toBytes());
  assert.equal(pages.length, 2);
  assert.doesNotMatch(pages[0].text, /Cabecera única/);
  assert.match(pages[1].text, /Cabecera única.*Primera fila/);
});

test("composición: espacios finales no generan páginas fantasma y una fila imposible falla", () => {
  const doc = new PDF({ size: [240, 200], margin: 20 });
  doc.gap(1000);
  doc.text("Único contenido");
  doc.columns("*");
  assert.equal(doc.pageCount, 1);
  const row = new PDF({ size: [240, 200], margin: 20 });
  row.columns("*")[0].text("Texto\n".repeat(40));
  assert.throws(() => row.toBytes(), /necesita .*disponibles/);
});

test("composición: celdas combinadas con colSpan y rowSpan", async () => {
  const doc = new PDF({ size: [400, 400], margin: 20 });
  doc.table({ text: "Producto", rowSpan: 2 }, { text: "Trimestre", colSpan: 2, style: { align: "center" } })
    .widths(120, 120, 120).padding(4)
    .headerRow("Ene", "Feb")
    .row({ text: "Zona norte", rowSpan: 2 }, "10", "20")
    .row("30", "40")
    .row({ text: "Total", colSpan: 2 }, "100");
  const [page] = await readPages(doc.toBytes());
  const at = text => page.items.find(item => item.str === text).transform;
  assert.ok(at("Trimestre")[4] > 140 + 60 && at("Trimestre")[4] < 260);
  assert.equal(at("Ene")[5], at("Feb")[5]);
  assert.ok(at("Ene")[5] < at("Trimestre")[5]);
  assert.ok(Math.abs(at("Ene")[4] - (140 + 4)) < 1 && Math.abs(at("Feb")[4] - (260 + 4)) < 1);
  assert.ok(Math.abs(at("30")[4] - (140 + 4)) < 1);
  assert.ok(at("30")[5] < at("10")[5]);
  assert.equal(at("Zona norte")[5], at("10")[5]);
  assert.ok(Math.abs(at("100")[4] - (260 + 4)) < 1);
  assert.ok(at("Total")[5] < at("30")[5]);
});

test("composición: rowSpan reparte la altura y mantiene el grupo en una página", async () => {
  const tall = "Línea\n".repeat(6).trim();
  const doc = new PDF({ size: [300, 260], margin: 20 });
  const table = doc.table("A", "B").widths("*", "*");
  for (let i = 1; i <= 4; i++) table.row(`Fila ${i}`, `${i}`);
  table.row({ text: tall, rowSpan: 2 }, "Arriba").row("Abajo");
  const pages = await readPages(doc.toBytes());
  assert.equal(pages.length, 2);
  assert.doesNotMatch(pages[0].text, /Arriba|Abajo|Línea/);
  assert.match(pages[1].text, /^A\s+B\s+Línea.*Arriba.*Abajo/);
  const items = pages[1].items;
  const y = text => items.find(item => item.str === text).transform[5];
  const lines = items.filter(item => item.str === "Línea").map(item => item.transform[5]);
  assert.ok(y("Abajo") < y("Arriba") && y("Abajo") > Math.min(...lines));
});

test("composición: errores de celdas combinadas", () => {
  const fails = (build, pattern) => {
    const doc = new PDF({ size: [300, 200], margin: 20 });
    build(doc);
    assert.throws(() => doc.toBytes(), pattern);
  };
  fails(doc => doc.table().widths("*", "*").row({ text: "X", colSpan: 3 }), /row\[1\]\.cell\[1\].*no cabe/);
  fails(doc => doc.table().widths("*", "*").row({ text: "X", colSpan: 0 }), /colSpan debe ser un entero/);
  fails(doc => doc.table().widths("*", "*").row({ text: "X", rowSpan: 2 }, "Y"), /rowSpan 2 supera/);
  fails(doc => doc.table().widths("*", "*").row({ text: "X", rowSpan: 2 }, "Y").row("A", "B"), /row\[2\]\.cell\[2\].*no cabe/);
  fails(doc => doc.table().widths("*", "*", "*").row({ text: "X", colSpan: 2 }), /row\[1\].*cubren 2 de 3/);
  fails(doc => doc.table({ text: "X", rowSpan: 2 }, "Y").widths("*", "*").row("A", "B"), /header.*rowSpan 2 supera/);
  fails(doc => doc.table("A", "B").widths("*", "*").row({ text: "Muy alta\n".repeat(20), rowSpan: 2 }, "1").row("2"),
    error => error instanceof LayoutError && error.path.includes("row[1-2]") && /rowSpan.*necesita/.test(error.message));
});
