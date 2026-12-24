import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { deflateSync } from "node:zlib";
import {
  PDF, LayoutError, formatearMonto, montoEnLetras, textoQRSunat, validarRUC,
  TipoComprobante, TipoDocumentoIdentidad,
} from "sanpdf";
import { jpeg, latin1 } from "./helpers/common.mjs";
import { deflate, encodeQR, inflate, layoutText } from "./helpers/internal.mjs";
import { encodePNG } from "./helpers/png.mjs";
import { decodeMatrix, qrVersion } from "./helpers/qr.mjs";
import { readPages, renderPage } from "./helpers/reader.mjs";

const pageText = async bytes => (await readPages(bytes)).map(page => page.text).join("\n");

test("celdas numéricas: sin ruido de coma flotante ni notación exponencial", async () => {
  const doc = new PDF();
  doc.table("Valor").widths("*").row(0.1 * 3).row(1e-7).row(1e21).row(250).row(-3.5).row(0.1 + 0.7).row(123456789012345678);
  const text = await pageText(doc.toBytes());
  for (const expected of ["0.3", "0.0000001", "1000000000000000000000", "250", "-3.5", "0.8", "123456789012345680"]) {
    assert.ok(text.split(" ").includes(expected), `falta ${expected} en ${text}`);
  }
  assert.doesNotMatch(text, /e[+-]\d|0\.30000000000000004/);
  for (const invalid of [NaN, Infinity, -Infinity]) {
    assert.throws(() => new PDF().table("A").row(invalid), /número finito/);
  }
});

const hexOf = text => Buffer.from(text, "latin1").toString("hex").toUpperCase();

test("texto: tabulador a espacios, NFC entre fragmentos y caracteres de control", async () => {
  const doc = new PDF({ compress: false });
  doc.text("a\tb");
  doc.text(["Cafe", { text: "\u0301", style: { bold: true } }]);
  const bytes = doc.toBytes();
  assert.ok(Buffer.from(bytes).toString("latin1").includes(`<${hexOf("a    b")}>`));
  assert.match(await pageText(bytes), /Café/);
  const control = new PDF();
  control.text("a\u0001b");
  assert.throws(() => control.toBytes(), error => error instanceof LayoutError && /Carácter de control U\+0001 no admitido\./.test(error.message));
  const delete_ = new PDF();
  delete_.text("a\u007fb");
  assert.throws(() => delete_.toBytes(), /Carácter de control U\+007F/);
  const lone = new PDF();
  lone.text(["x", { text: "\u0301\u0302", style: { bold: true } }]);
  assert.throws(() => lone.toBytes(), /«.» \(U\+0301\) no se puede mostrar con las fuentes estándar/);
});

test("texto: espacios iniciales y múltiples se conservan; los saltos automáticos descartan los de la costura", () => {
  const doc = new PDF({ compress: false, size: [300, 200], margin: 20 });
  doc.text("    sangría   doble");
  assert.ok(latin1(doc.toBytes()).includes(`<${hexOf("    sangría   doble")}>`));
  const style = { size: 12, width: 100 };
  const lines = layoutText("uno dos     tres cuatro cinco seis siete", style).lines.map(line => line.text);
  assert.ok(lines.length > 1);
  for (const line of lines) assert.equal(line, line.trim(), `"${line}" conserva espacios en el salto`);
  assert.deepEqual(layoutText("  a     b  ", { width: 200 }).lines.map(line => line.text), ["  a     b  "]);
  assert.deepEqual(layoutText("a\n  b  \n", { width: 200 }).lines.map(line => line.text), ["a", "  b  ", ""]);
});

test("enlaces: solo http, https, mailto y tel", () => {
  for (const url of ["javascript:alert(1)", "JavaScript:alert(1)", "file:///etc/passwd", "data:text/html,hola", "ftp://example.com"]) {
    assert.throws(() => new PDF().text("x").link(url), /Enlace no permitido: solo http, https, mailto o tel\./, url);
    assert.throws(() => new PDF().text([{ text: "x", link: url }]), /Enlace no permitido/, url);
  }
  const doc = new PDF();
  for (const url of ["https://example.com", "HTTP://example.com", "mailto:ventas@example.com", "TEL:+51999888777"]) doc.text("x").link(url);
  assert.equal(doc.pageCount, 1);
  assert.throws(() => new PDF().text("x").link("example.com"), /esquema/);
});

test("marcadores: título vacío o inválido falla con la ruta del elemento", () => {
  const empty = new PDF();
  empty.text("").bookmark();
  assert.throws(() => empty.toBytes(), error => error instanceof LayoutError
    && error.path === "documento.content.column[1]" && /El marcador necesita un título/.test(error.message));
  const lone = new PDF();
  lone.text("ok");
  lone.text("x").bookmark("\ud800");
  assert.throws(() => lone.toBytes(), error => error instanceof LayoutError && error.path === "documento.content.column[2]");
  const section = new PDF();
  section.header().text("x").bookmark();
  assert.throws(() => section.toBytes(), error => error instanceof LayoutError && /encabezado o pie/.test(error.message));
});

test("encabezado, pie y numeración: límites con mensajes claros", () => {
  const tall = new PDF({ size: [200, 100], margin: 10 });
  tall.header().text("alto\n".repeat(20));
  tall.text("contenido");
  assert.throws(() => tall.toBytes(), error => error instanceof LayoutError && /no dejan altura útil para el contenido/.test(error.message));
  const wide = new PDF({ size: [200, 200], margin: 20 });
  wide.footer().pageNumber(`Página {page} de {pages} ${"x".repeat(100)}`);
  assert.throws(() => wide.toBytes(), error => error instanceof LayoutError && /debe caber en una línea/.test(error.message));
  assert.throws(() => new PDF().footer().pageNumber(""), /El formato de numeración no puede estar vacío\./);
  assert.throws(() => new PDF().footer().pageNumber(5), /debe ser texto/);
});

test("texto colocado con at() sin width: salta de línea hasta el margen derecho", async () => {
  const doc = new PDF();
  doc.at(400, 100).text("Cliente: Empresa Ejemplo S.A.C., Av. Los Alamos 123, Lima");
  const [page] = await readPages(doc.toBytes());
  const items = page.items.filter(item => item.str.trim());
  assert.ok(items.length > 1, "debe ocupar varias líneas");
  for (const item of items) {
    assert.ok(item.transform[4] >= 400 - 1e-6, `x=${item.transform[4]}`);
    assert.ok(item.transform[4] + item.width <= page.width - 40 + 1e-3, `borde derecho ${item.transform[4] + item.width}`);
  }
  const pastMargin = new PDF();
  pastMargin.at(560, 100).text("Hola");
  const [late] = await readPages(pastMargin.toBytes());
  assert.ok(late.items[0].transform[4] + late.items[0].width <= late.width);
  assert.throws(() => { const far = new PDF(); far.at(594, 10).text("W"); far.toBytes(); }, error => error instanceof LayoutError && /no cabe/.test(error.message));
  assert.throws(() => { const out = new PDF(); out.at(700, 10).text("W"); out.toBytes(); }, error => error instanceof LayoutError && /fuera de la página/.test(error.message));
});

test("texto colocado con at() sin width: la alineación usa el ancho disponible", async () => {
  const doc = new PDF();
  doc.at(400, 100).text("Hola").alignCenter();
  doc.at(400, 200).text("Hola").alignRight();
  const [page] = await readPages(doc.toBytes());
  const [center, right] = page.items.filter(item => item.str.trim());
  const available = page.width - 40 - 400;
  assert.ok(Math.abs(center.transform[4] + center.width / 2 - (400 + available / 2)) < 0.5);
  assert.ok(Math.abs(right.transform[4] + right.width - (400 + available)) < 0.5);
});

test("tablas: sin widths() las columnas se reparten por igual, también con colSpan", async () => {
  const doc = new PDF({ size: [400, 300], margin: 20 });
  doc.table("A", "B", "C").row("x", "y", "z");
  const [page] = await readPages(doc.toBytes());
  const x = label => page.items.find(item => item.str === label).transform[4];
  assert.ok(Math.abs((x("B") - x("A")) - (x("C") - x("B"))) < 1e-6);
  assert.ok(Math.abs((x("B") - x("A")) - 360 / 3) < 1e-6);
  const spanned = new PDF({ size: [400, 300], margin: 20 });
  spanned.table({ text: "AB", colSpan: 2 }, "C").row("x", "y", "z");
  const [wide] = await readPages(spanned.toBytes());
  assert.ok(Math.abs(wide.items.find(item => item.str === "z").transform[4] - wide.items.find(item => item.str === "y").transform[4] - 120) < 1e-6);
  const empty = new PDF();
  empty.table();
  assert.throws(() => empty.toBytes(), error => error instanceof LayoutError && /widths\(\)/.test(error.message));
});

test("tablas: la fila de totales nunca queda sola en una página", async () => {
  for (let rows = 1; rows <= 14; rows++) {
    const doc = new PDF({ size: [300, 200], margin: 20 });
    const table = doc.table("Concepto").widths("*");
    for (let index = 1; index <= rows; index++) table.row(`Fila ${index}`);
    table.footerRow("Total final");
    const pages = await readPages(doc.toBytes());
    const last = pages.at(-1).text;
    assert.match(last, /Total final/, `filas=${rows}`);
    assert.match(last, new RegExp(`Fila ${rows}\\b`), `filas=${rows}: los totales deben ir con la última fila`);
  }
});

test("imágenes: una imagen más ancha que el espacio disponible se reduce proporcionalmente", async () => {
  const doc = new PDF({ size: [200, 200], margin: 20 });
  doc.image(jpeg).width(500);
  assert.equal(doc.pageCount, 1);
  const { pixel } = await renderPage(doc.toBytes());
  assert.ok(pixel(25, 30)[0] > 150, "la imagen empieza en el margen");
  assert.ok(pixel(175, 30)[2] > 150, "y termina en el margen derecho");
  assert.deepEqual(pixel(190, 30), [255, 255, 255]);
  assert.deepEqual(pixel(100, 120), [255, 255, 255], "el alto se reduce con la misma proporción (80 pt)");
  const boxed = new PDF({ size: [200, 200], margin: 20 });
  boxed.image(jpeg).width(500).height(400);
  assert.equal(boxed.pageCount, 1);
});

const imagePlacement = bytes => {
  const [, width, height, x, y] = /([\d.]+) 0 0 ([\d.]+) ([\d.-]+) ([\d.-]+) cm/.exec(latin1(bytes)).map(Number);
  return { width, height, x, y };
};
const grayPNG = (width, height) => encodePNG({ width, height, colorType: 0, sample: () => [0] });
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-3, `${actual} vs ${expected}`);

test("imágenes: una imagen más alta que la página se reduce y cabe en una sola", () => {
  const margin = 50;
  const usableHeight = 300;
  const tall = grayPNG(100, 500);
  const build = add => {
    const doc = new PDF({ compress: false, size: [300, usableHeight + 2 * margin], margin });
    add(doc);
    assert.equal(doc.pageCount, 1);
    return imagePlacement(doc.toBytes());
  };
  for (const add of [doc => doc.image(tall), doc => doc.image(tall).height(1000), doc => doc.image(tall).width(150).height(900)]) {
    const image = build(add);
    closeTo(image.height, usableHeight);
    closeTo(image.width, usableHeight / 5);
    closeTo(image.y, margin);
  }
  const small = build(doc => doc.image(grayPNG(100, 50)));
  closeTo(small.width, 100);
  closeTo(small.height, 50);
  for (const [width, height] of [[70, 3000], [333, 997], [600, 3000]]) {
    const doc = new PDF();
    doc.image(grayPNG(width, height));
    assert.equal(doc.pageCount, 1, `${width}x${height}`);
  }
});

test("imágenes: una imagen alta precedida de texto pasa completa a la página siguiente", async () => {
  const doc = new PDF({ compress: false, size: [300, 400], margin: 50 });
  doc.text("Antes");
  doc.image(grayPNG(100, 500));
  assert.equal(doc.pageCount, 2);
  const bytes = doc.toBytes();
  closeTo(imagePlacement(bytes).height, 300);
  const pages = await readPages(bytes);
  assert.equal(pages[0].text, "Antes");
  assert.equal(pages[1].text, "");
  const { pixel } = await renderPage(bytes, 2);
  assert.deepEqual(pixel(80, 55), [0, 0, 0]);
  assert.deepEqual(pixel(80, 345), [0, 0, 0]);
});

test("imágenes: el alto disponible descuenta encabezado y pie; at() no reduce", () => {
  const doc = new PDF({ compress: false, size: [300, 400], margin: 50 });
  doc.header().text("Encabezado");
  doc.footer().text("Pie");
  doc.image(grayPNG(100, 500));
  assert.equal(doc.pageCount, 1);
  const sectionHeight = 13.872 + 12;
  const image = imagePlacement(doc.toBytes());
  closeTo(image.height, 300 - 2 * sectionHeight);
  closeTo(image.width / image.height, 0.2);
  closeTo(image.y, 50 + sectionHeight);
  const placed = new PDF({ compress: false, size: [300, 400], margin: 50 });
  placed.at(0, 0).image(grayPNG(100, 500));
  const free = imagePlacement(placed.toBytes());
  closeTo(free.width, 100);
  closeTo(free.height, 500);
});

test("enlaces: un Unicode inválido lanza RangeError al llamar", () => {
  const invalid = { name: "RangeError", message: "El enlace contiene Unicode inválido." };
  assert.throws(() => new PDF().text("x").link("https://x.com/\uD800"), invalid);
  assert.throws(() => new PDF().text([{ text: "x", link: "https://x.com/\uDC00" }]), invalid);
});

test("contenido enorme: celdas de 150000 líneas y palabras muy largas se generan", () => {
  const cell = new PDF({ compress: false });
  cell.table("A").row("x\n".repeat(150000));
  assert.ok(cell.toBytes().length > 0);
  const word = new PDF({ compress: false });
  word.text("x".repeat(200000));
  word.table("A").row("x".repeat(200000));
  assert.ok(word.toBytes().length > 0);
});

test("argumentos inválidos: tamaño, columnas y utilidades de Perú lanzan RangeError", () => {
  assert.throws(() => new PDF().columns(), RangeError);
  assert.throws(() => new PDF({ size: "A0" }), RangeError);
  assert.throws(() => formatearMonto(1, { moneda: "EUR" }), RangeError);
  assert.throws(() => montoEnLetras(1, { conector: "O" }), RangeError);
  const datos = {
    rucEmisor: "20131312955", tipoComprobante: TipoComprobante.FACTURA, serie: "F001", numero: 1,
    igv: 18, total: 118, fechaEmision: "2026-10-31",
    tipoDocumentoAdquirente: TipoDocumentoIdentidad.RUC, numeroDocumentoAdquirente: "20100070970",
  };
  for (const invalid of [
    { rucEmisor: "20131312954" }, { tipoComprobante: "99" }, { serie: "F1" }, { numero: "123456789" },
    { tipoDocumentoAdquirente: "Z" }, { numeroDocumentoAdquirente: "" }, { hash: "a|b" },
  ]) assert.throws(() => textoQRSunat({ ...datos, ...invalid }), RangeError, JSON.stringify(invalid));
});

function withExif(orientation, littleEndian = false) {
  const tiff = littleEndian
    ? [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0, 0, 0, 0, 0]
    : [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0];
  const body = [...new TextEncoder().encode("Exif"), 0, 0, ...tiff];
  const segment = [0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  return Uint8Array.from([...jpeg.subarray(0, 2), ...segment, ...jpeg.subarray(2)]);
}

test("imágenes JPEG: la orientación EXIF 1-8 se aplica al dibujar", async () => {
  const isRed = ([r, , b]) => r > b;
  const isBlue = ([r, , b]) => b > r;
  const source = { 1: x => x, 2: x => 1 - x, 3: x => 1 - x, 4: x => x };
  for (let orientation = 1; orientation <= 8; orientation++) {
    for (const littleEndian of [false, true]) {
      const doc = new PDF({ size: [100, 100], margin: 0 });
      const turned = orientation >= 5;
      doc.at(0, 0).image(withExif(orientation, littleEndian)).width(turned ? 32 : 64);
      const { pixel } = await renderPage(doc.toBytes());
      const width = turned ? 32 : 64;
      const height = turned ? 64 : 32;
      const at = (fx, fy) => pixel(fx * width, fy * height);
      const left = (fx, fy) => {
        if (orientation <= 4) return source[orientation](fx) < 0.5;
        return (orientation <= 6 ? fy : 1 - fy) < 0.5;
      };
      for (const [fx, fy] of [[0.25, 0.5], [0.75, 0.5], [0.5, 0.25], [0.5, 0.75]]) {
        if (orientation <= 4 && fx === 0.5) continue;
        if (orientation >= 5 && fy === 0.5) continue;
        const expectRed = left(fx, fy);
        const color = at(fx, fy);
        assert.ok(expectRed ? isRed(color) : isBlue(color), `orientación ${orientation} en (${fx}, ${fy}): ${color}`);
      }
    }
  }
  const turned = new PDF({ size: [100, 100], margin: 0 });
  turned.image(withExif(6)).width(20);
  const natural = new PDF({ size: [100, 100], margin: 0 });
  natural.image(jpeg).width(20);
  assert.ok(turned.toBytes().length > 0);
  const turnedPages = await readPages(turned.toBytes());
  assert.equal(turnedPages.length, 1);
  const flowTall = new PDF({ size: [100, 100], margin: 0 });
  flowTall.image(withExif(6)).width(16);
  flowTall.text("debajo");
  const [flowPage] = await readPages(flowTall.toBytes());
  const naturalFlow = new PDF({ size: [100, 100], margin: 0 });
  naturalFlow.image(jpeg).width(16);
  naturalFlow.text("debajo");
  const [naturalPage] = await readPages(naturalFlow.toBytes());
  const below = page => page.items.find(item => item.str === "debajo").transform[5];
  assert.ok(below(naturalPage) - below(flowPage) > 20, "el alto usa la proporción ya girada (32 frente a 8 pt)");
  const unknown = Uint8Array.from(withExif(9));
  assert.doesNotThrow(() => new PDF().image(unknown));
});

test("QR: ECI UTF-8 solo con caracteres no ASCII; el contenido ASCII no cambia", () => {
  for (const text of ["Ñandú €", "Ñ€".repeat(40), "Año 2026 ✓".slice(0, 8)]) {
    for (const level of ["L", "M", "Q", "H"]) assert.equal(decodeMatrix(encodeQR(text, level)), text, `${level}: ${text}`);
  }
  assert.equal(qrVersion(encodeQR("abcdefghijklmnopq", "L")), 1);
  assert.equal(qrVersion(encodeQR("é".repeat(8) + "a", "L")), 2);
  assert.equal(decodeMatrix(encodeQR("é".repeat(8) + "a", "L")), "é".repeat(8) + "a");
  const sunat = textoQRSunat({
    rucEmisor: "20123456786", tipoComprobante: "03", serie: "B001", numero: 12, igv: 18, total: 118,
    fechaEmision: "2026-09-27", tipoDocumentoAdquirente: "1", numeroDocumentoAdquirente: "12345678",
  });
  assert.equal(sunat, "20123456786|03|B001|12|18.00|118.00|2026-09-27|1|12345678|");
  const golden = createHash("sha256").update(JSON.stringify(encodeQR("20123456789|03|B001|00000012|18.00|118.00|2026-09-27|1|12345678|", "M").modules)).digest("hex");
  assert.equal(golden, "f6603bb14f572f27bffe0d3e23b4cfe56949e4a475eb2dbfdfa94b10b75ab2e4");
  assert.throws(() => encodeQR("x".repeat(8000), "L"), error => !/nivel L/.test(error.message));
  assert.throws(() => encodeQR("x".repeat(8000), "M"), /usa el nivel L/);
  assert.throws(() => encodeQR("x", "toString"), /Nivel de corrección QR inválido/);
});

test("space(h): ocupa exactamente h, sin sumar la separación antes ni después", async () => {
  const distance = async (gap, space) => {
    const doc = new PDF({ size: [200, 300], margin: 0 });
    doc.gap(gap);
    doc.text("A").fontSize(10);
    if (space !== undefined) doc.space(space);
    doc.text("B").fontSize(10);
    const [page] = await readPages(doc.toBytes());
    const y = label => page.items.find(item => item.str === label).transform[5];
    return y("A") - y("B");
  };
  const withoutSpace = await distance(0, undefined);
  assert.ok(Math.abs(await distance(0, 50) - withoutSpace - 50) < 1e-6);
  assert.ok(Math.abs(await distance(12, 50) - withoutSpace - 50) < 1e-6);
  assert.ok(Math.abs(await distance(30, 0) - withoutSpace) < 1e-6);
});

test("validación en la llamada: errores de tipo y rango en español", () => {
  const doc = new PDF();
  assert.throws(() => doc.gap(-1), RangeError);
  assert.throws(() => doc.space(-5), RangeError);
  assert.throws(() => doc.space("a"), TypeError);
  assert.throws(() => doc.heading("x", 4), /nivel del título/);
  assert.throws(() => doc.heading("x", "1"), /nivel del título/);
  assert.throws(() => doc.heading("x", 0.5), /nivel del título/);
  assert.throws(() => doc.text("x").color(null), /El color debe ser/);
  assert.throws(() => doc.text("x").color(undefined), /El color debe ser/);
  assert.throws(() => doc.text("x").fill(5), /El color debe ser/);
  assert.throws(() => doc.text("x").font("Comic"), /Fuente estándar/);
  assert.throws(() => doc.text("x").padding(-1), /negativo/);
  assert.throws(() => doc.table("A").padding("x"), TypeError);
  assert.throws(() => doc.table("A").border("#000", -1), RangeError);
  assert.throws(() => doc.qr("x").size(0), /mayor que cero/);
  assert.throws(() => doc.qr("x").errorCorrection("Z"), /Nivel de corrección/);
  assert.throws(() => doc.qr(5), TypeError);
  assert.throws(() => doc.image(jpeg).width(-3), RangeError);
  assert.throws(() => doc.list("x").ordered("a"), TypeError);
  assert.throws(() => doc.list("x").bullet(""), RangeError);
  assert.throws(() => doc.divider().thickness(0), RangeError);
  assert.throws(() => doc.table("A").alignColumns("middle"), /Alineación inválida/);
  assert.throws(() => doc.text("x").alignCenter().link(5), TypeError);
  assert.throws(() => new PDF({ landscape: "si" }), TypeError);
  assert.throws(() => new PDF({ compress: 1 }), TypeError);
  assert.throws(() => new PDF({ title: 5 }), TypeError);
  assert.throws(() => new PDF({ author: {} }), TypeError);
  assert.throws(() => new PDF({ keywords: [] }), TypeError);
  assert.throws(() => new PDF(null), TypeError);
  assert.throws(() => doc.table("A").row(null), TypeError);
  assert.throws(() => doc.table("A").row({ text: "x", fill: null }), /El color debe ser/);
  assert.throws(() => doc.table("A").row({ text: "x", style: { color: null } }), /El color debe ser/);
});

test("celdas: mutar el objeto después de row() no cambia el PDF", () => {
  const build = mutate => {
    const doc = new PDF({ compress: false });
    const cell = { text: ["Original", { text: " negrita", style: { bold: true } }], style: { align: "right" }, fill: "#FFEEAA" };
    doc.table("A").widths("*").row(cell);
    if (mutate) {
      cell.text = "Mutado";
      cell.style.align = "left";
      cell.fill = "#000000";
      cell.colSpan = 5;
    }
    return doc.toBytes();
  };
  assert.deepEqual(build(true), build(false));
});

test("RUC: prefijos 10, 15, 16, 17 y 20 válidos; otros prefijos rechazados", () => {
  const withCheckDigit = base => {
    const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
    const suma = pesos.reduce((total, peso, index) => total + peso * Number(base[index]), 0);
    const resto = 11 - (suma % 11);
    return base + String(resto === 10 ? 0 : resto === 11 ? 1 : resto);
  };
  for (const prefix of ["10", "15", "16", "17", "20"]) assert.equal(validarRUC(withCheckDigit(`${prefix}12345678`)), true, prefix);
  for (const prefix of ["11", "12", "18", "19", "21", "30", "00"]) assert.equal(validarRUC(withCheckDigit(`${prefix}12345678`)), false, prefix);
  assert.equal(validarRUC("20123456780"), false);
});

test("Perú: redondeo half-up exacto sobre la representación decimal", () => {
  const casos = [
    [1.005, "S/ 1.01"], [2.675, "S/ 2.68"], [0.125, "S/ 0.13"], [0.005, "S/ 0.01"], [0.004999, "S/ 0.00"],
    [1.0049999999, "S/ 1.00"], [8.345, "S/ 8.35"], [0.1 + 0.2, "S/ 0.30"], [1e-7, "S/ 0.00"],
    [123456789.994, "S/ 123,456,789.99"], [123456789.995, "S/ 123,456,790.00"], [999999999999.99, "S/ 999,999,999,999.99"],
    [0, "S/ 0.00"], [5, "S/ 5.00"],
  ];
  for (const [monto, esperado] of casos) assert.equal(formatearMonto(monto), esperado, String(monto));
  assert.throws(() => formatearMonto(999999999999.995), /supera/);
  assert.equal(montoEnLetras(0.995), "UNO CON 00/100 SOLES");
  assert.equal(montoEnLetras(2.675), "DOS CON 68/100 SOLES");
});

test("Perú: textoQRSunat limita importes, fechas y catálogos", () => {
  const base = {
    rucEmisor: "20123456786", tipoComprobante: TipoComprobante.FACTURA, serie: "F001", numero: 1, igv: 18, total: 118,
    fechaEmision: "2026-09-27", tipoDocumentoAdquirente: TipoDocumentoIdentidad.RUC, numeroDocumentoAdquirente: "20100070970",
  };
  assert.match(textoQRSunat(base), /^20123456786\|01\|F001\|1\|18\.00\|118\.00\|2026-09-27\|6\|20100070970\|$/);
  assert.throws(() => textoQRSunat({ ...base, igv: 1e12 }), /entre 0 y 999 999 999 999\.99/);
  assert.throws(() => textoQRSunat({ ...base, total: 1e13 }), /entre 0 y 999 999 999 999\.99/);
  assert.match(textoQRSunat({ ...base, total: 999999999999.99 }), /\|999999999999\.99\|/);
  assert.throws(() => textoQRSunat({ ...base, fechaEmision: "0999-01-01" }), /Fecha de emisión inválida/);
  assert.throws(() => textoQRSunat({ ...base, fechaEmision: new Date(Date.UTC(500, 0, 1, 12)) }), /no es válida/);
  assert.throws(() => textoQRSunat({ ...base, tipoComprobante: "99" }), /catálogo 01/);
  assert.throws(() => textoQRSunat({ ...base, tipoDocumentoAdquirente: "Z" }), /catálogo 06/);
});

test("at(): las líneas se dibujan hacia la izquierda y hacia arriba", async () => {
  const doc = new PDF({ size: [200, 200], margin: 0 });
  doc.at(150, 150).line(50, 50).thickness(6);
  doc.at(50, 150).line(150, 50).thickness(6);
  doc.at(100, 10).line(100, 90).thickness(6);
  doc.at(190, 100).line(110, 100).thickness(6);
  const { pixel } = await renderPage(doc.toBytes());
  const dark = point => point.every(channel => channel < 100);
  assert.ok(dark(pixel(100, 100)));
  assert.ok(dark(pixel(75, 75)));
  assert.ok(dark(pixel(125, 125)));
  assert.ok(dark(pixel(75, 125)));
  assert.ok(dark(pixel(125, 75)));
  assert.ok(dark(pixel(100, 40)));
  assert.ok(dark(pixel(150, 100)));
  assert.deepEqual(pixel(20, 20), [255, 255, 255]);
  assert.deepEqual(pixel(180, 20), [255, 255, 255]);
});

test("at(): el recuadro sin relleno ni borde usa un borde negro; el borde por defecto mide 0.5", () => {
  const doc = new PDF({ compress: false, size: [200, 200] });
  doc.at(10, 10).box(50, 50);
  doc.at(80, 10).box(50, 50).fill("#FF0000");
  const content = latin1(doc.toBytes());
  assert.match(content, /0 0 0 RG\n0\.5 w\n/);
  assert.equal(content.split("0 0 0 RG").length - 1, 1);
});

test("inflate: datos dañados, truncados o ajenos fallan con error", () => {
  const original = new TextEncoder().encode("Contenido de prueba para comprimir. ".repeat(200));
  const good = deflate(original);
  assert.deepEqual(inflate(good), original);
  assert.throws(() => inflate(new Uint8Array(0)));
  assert.throws(() => inflate(good.subarray(0, good.length >> 1)));
  assert.throws(() => inflate(good.subarray(0, good.length - 4)));
  const header = good.slice();
  header[0] = 0x00;
  assert.throws(() => inflate(header));
  const middle = good.slice();
  middle[middle.length >> 1] ^= 0xff;
  assert.throws(() => inflate(middle));
  assert.throws(() => inflate(Uint8Array.from({ length: 64 }, (_, index) => (index * 37) & 255)));
  const stored = new Uint8Array(deflateSync(original, { level: 0 }));
  stored[5] ^= 0xff;
  assert.throws(() => inflate(stored));
});

test("header() y footer() devuelven secciones con pageNumber y sin pageBreak", () => {
  const doc = new PDF();
  const section = doc.header();
  assert.equal(typeof section.pageNumber, "function");
  assert.equal(section.pageBreak, undefined);
  const [left, right] = doc.footer().columns("*", 80);
  assert.equal(typeof left.pageNumber, "function");
  assert.equal(typeof right.pageNumber, "function");
  assert.equal(doc.pageNumber, undefined);
  assert.equal(typeof doc.pageBreak, "function");
  assert.equal(doc.columns("*")[0].pageNumber, undefined);
});
