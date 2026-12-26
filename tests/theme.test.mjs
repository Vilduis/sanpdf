import assert from "node:assert/strict";
import test from "node:test";
import { PDF, rgb } from "sanpdf";
import { jpeg, latin1 } from "./helpers/common.mjs";

const GREEN = "#16A34A";
const YELLOW = "#FFEE00";
const NAVY = "#102A43";
const BLACK = "0 0 0";
const WHITE = "1 1 1";
const RED = "1 0 0";
const DEFAULT_HEADER = "0.94 0.96 0.98";
const LINE_GRAY = "0.75 0.78 0.82";

const operands = code => [1, 3, 5].map(index => String(Number((parseInt(code.slice(index, index + 2), 16) / 255).toFixed(6)))).join(" ");

const themed = (theme, options = {}) => new PDF({ compress: false, size: [500, 700], margin: 20, theme, ...options });

function inspect(doc) {
  const content = latin1(doc.toBytes());
  const fonts = Object.fromEntries([...content.matchAll(/\/(F\d+) (\d+) 0 R/g)].map(([, name, id]) =>
    [name, new RegExp(`\\n${id} 0 obj\\n[^]*?/BaseFont /(\\S+)`).exec(content)[1]]));
  const texts = new Map([...content.matchAll(/\/(F\d+) (\S+) Tf\n(.+) rg\n.+ Tm\n<([0-9A-Fa-f]*)> Tj/g)].map(([, font, size, color, code]) =>
    [new TextDecoder("windows-1252").decode(Buffer.from(code, "hex")), { font: fonts[font], size: Number(size), color }]));
  return {
    color: text => texts.get(text)?.color,
    font: text => texts.get(text)?.font,
    size: text => texts.get(text)?.size,
    fills: [...content.matchAll(/(?:^|\n)q\n(\S+ \S+ \S+) rg\n(?:\S+ \S+ \S+ RG\n\S+ w\n)?\S+ \S+ \S+ \S+ re/g)].map(match => match[1]),
    lines: [...content.matchAll(/(\S+ \S+ \S+) RG\n(\S+) w\n\S+ \S+ m\n/g)].map(match => match[1]),
    borders: [...content.matchAll(/(\S+ \S+ \S+) RG\n\S+ w\n\S+ \S+ \S+ \S+ re/g)].map(match => match[1]),
  };
}

function fill(doc) {
  doc.header().text("Encabezado").bold();
  doc.footer().pageNumber().alignCenter();
  doc.heading("Título").bookmark();
  doc.text(["Texto ", { text: "rojo", style: { color: "#FF0000" } }]).padding(4).fill("#EEEEEE");
  doc.list("Uno", "Dos").ordered();
  doc.divider();
  doc.table("A", { text: "B", fill: "#ABCDEF" }).stripedRows().row(1, 2).row(3, 4).footerRow("Total", 6);
  doc.image(jpeg).width(40);
  doc.qr("contenido").size(60);
  const [left, right] = doc.columns("*", "*");
  left.heading("Izquierda", 2);
  right.divider().color("#00FF00");
  doc.at(300, 300).text("Sello");
  doc.at(300, 320).box(20, 20);
  doc.at(300, 350).line(400, 350);
  return doc;
}

test("theme: sin tema, con undefined, vacío o con campos undefined los bytes son idénticos", () => {
  for (const compress of [true, false]) {
    const reference = fill(new PDF({ compress })).toBytes();
    for (const theme of [undefined, {}, { primary: undefined, text: undefined, font: undefined, fontSize: undefined }]) {
      assert.deepEqual(fill(new PDF({ compress, theme })).toBytes(), reference);
    }
  }
});

test("theme.primary: títulos, cabecera de tabla y divisores, sin tocar lo demás", () => {
  const doc = themed({ primary: GREEN });
  doc.heading("Titular");
  doc.text("Normal");
  doc.divider();
  doc.table("Cabecera").stripedRows("#EEEEEE").row("Fila").row("Alterna").footerRow("Total");
  doc.qr("contenido").size(60);
  doc.at(10, 400).line(50, 400);
  doc.at(10, 500).box(20, 20);
  const { color, fills, lines, borders } = inspect(doc);
  assert.equal(color("Titular"), operands(GREEN));
  assert.deepEqual(["Normal", "Fila", "Total"].map(color), [BLACK, BLACK, BLACK]);
  assert.deepEqual(lines, [operands(GREEN), BLACK]);
  assert.deepEqual(borders, [LINE_GRAY, LINE_GRAY, LINE_GRAY, LINE_GRAY, BLACK]);
  assert.equal(fills.filter(value => value === operands(GREEN)).length, 1, "solo la cabecera usa el color primario");
  assert.ok(fills.includes(DEFAULT_HEADER), "los totales conservan su fondo");
  assert.ok(fills.includes(operands("#EEEEEE")), "las filas alternadas conservan su fondo");
});

test("theme.text, theme.font y theme.fontSize: se heredan en todo el texto y no escalan los títulos", () => {
  const doc = themed({ text: NAVY, font: "Times-Roman", fontSize: 9 });
  doc.header().text("Encabezado");
  doc.footer().pageNumber("{page}/{pages}");
  doc.heading("Titular", 2);
  doc.text("Normal");
  doc.list("Elemento");
  doc.table("Cabecera").row("Fila").footerRow("Total");
  doc.columns("*")[0].text("Columna");
  doc.at(100, 500).text("Sello");
  const { color, font, size, fills } = inspect(doc);
  for (const text of ["Encabezado", "1/1", "Normal", "Elemento", "•", "Cabecera", "Fila", "Total", "Columna", "Sello"]) {
    assert.equal(color(text), operands(NAVY), text);
    assert.equal(size(text), 9, text);
    assert.match(font(text), /^Times-/, text);
  }
  assert.deepEqual([color("Titular"), size("Titular"), font("Titular")], [operands(NAVY), 16, "Times-Bold"]);
  assert.deepEqual(fills, [DEFAULT_HEADER, DEFAULT_HEADER], "sin primary los fondos no cambian");
});

test("theme: las opciones font y fontSize del documento tienen prioridad", () => {
  const doc = themed({ font: "Times-Roman", fontSize: 9 }, { font: "Courier", fontSize: 14 });
  doc.text("Normal");
  const { font, size } = inspect(doc);
  assert.deepEqual([font("Normal"), size("Normal")], ["Courier", 14]);
  const partial = themed({ font: "Times-Roman", fontSize: 9 }, { fontSize: 14 });
  partial.text("Normal");
  assert.deepEqual([inspect(partial).font("Normal"), inspect(partial).size("Normal")], ["Times-Roman", 14]);
});

test("theme: el estilo explícito de cada elemento gana", () => {
  const doc = themed({ primary: GREEN, text: NAVY, font: "Times-Roman", fontSize: 9 });
  doc.heading("Titular").color("#FF0000");
  doc.heading([{ text: "Fragmento", style: { color: "#FF0000" } }, "Resto"]);
  doc.text("Normal").color("#FF0000").font("Courier").fontSize(15);
  doc.list("Elemento").style({ color: "#FF0000" });
  doc.divider().color("#FF0000");
  const { color, font, size, lines } = inspect(doc);
  assert.deepEqual(["Titular", "Fragmento", "Normal", "Elemento"].map(color), [RED, RED, RED, RED]);
  assert.equal(color("Resto"), operands(GREEN));
  assert.deepEqual([font("Normal"), size("Normal")], ["Courier", 15]);
  assert.deepEqual(lines, [RED]);
});

test("theme: el texto de la cabecera es blanco o negro según el contraste con el color primario", () => {
  const cases = [[NAVY, WHITE], [YELLOW, BLACK], ["#000000", WHITE], ["#FFFFFF", BLACK], ["#757575", WHITE], ["#777777", BLACK]];
  for (const [primary, expected] of cases) {
    const doc = themed({ primary, text: "#FF0000" });
    doc.table("Cabecera").row("Fila");
    const { color, fills } = inspect(doc);
    assert.deepEqual([color("Cabecera"), color("Fila"), fills[0]], [expected, RED, operands(primary)], primary);
  }
});

test("theme: en la cabecera ganan el fondo y el color de texto del usuario", () => {
  const withHeader = (configure, cell = "Cabecera") => {
    const doc = themed({ primary: NAVY });
    configure(doc.table(cell, "Otra").row("Fila", "x"));
    const { color, fills } = inspect(doc);
    return { cell: color("Cabecera"), other: color("Otra"), fills: fills.slice(0, 2) };
  };
  const navy = operands(NAVY);
  const yellow = operands(YELLOW);
  const none = () => {};
  assert.deepEqual(withHeader(table => table.headerFill(YELLOW)), { cell: BLACK, other: BLACK, fills: [yellow, yellow] });
  assert.deepEqual(withHeader(table => table.headerStyle({ color: "#FF0000" })), { cell: RED, other: RED, fills: [navy, navy] });
  assert.deepEqual(withHeader(table => table.style({ color: "#FF0000" })), { cell: RED, other: RED, fills: [navy, navy] });
  assert.deepEqual(withHeader(none, { text: "Cabecera", fill: YELLOW }), { cell: BLACK, other: WHITE, fills: [yellow, navy] });
  assert.deepEqual(withHeader(none, { text: "Cabecera", style: { color: "#FF0000" } }), { cell: RED, other: WHITE, fills: [navy, navy] });
  assert.deepEqual(withHeader(none, { text: [{ text: "Cabecera", style: { color: "#FF0000" } }] }), { cell: RED, other: WHITE, fills: [navy, navy] });
  assert.deepEqual(withHeader(table => table.headerStyle({ italic: true })), { cell: WHITE, other: WHITE, fills: [navy, navy] });
});

test("theme: se aplica en columnas anidadas, encabezado y pie", () => {
  const doc = themed({ primary: NAVY });
  doc.header().heading("Arriba", 3);
  doc.footer().divider();
  doc.footer().columns("*")[0].heading("Abajo", 3);
  const [column] = doc.columns("*", "*");
  const [nested] = column.columns("*");
  nested.heading("Dentro", 2);
  nested.divider();
  nested.table("Cabecera").row("Fila");
  const { color, fills, lines } = inspect(doc);
  assert.deepEqual(["Arriba", "Abajo", "Dentro"].map(color), Array(3).fill(operands(NAVY)));
  assert.deepEqual([color("Cabecera"), color("Fila"), fills[0]], [WHITE, BLACK, operands(NAVY)]);
  assert.deepEqual(lines, [operands(NAVY), operands(NAVY)]);
});

test("theme: valida tipos, valores y claves al crear el documento", () => {
  const invalid = [
    [null, TypeError, /tema debe ser un objeto/],
    ["verde", TypeError, /tema debe ser un objeto/],
    [[], TypeError, /tema debe ser un objeto/],
    [{ secondary: GREEN }, RangeError, /tema no admite "secondary"/],
    [{ primary: 5 }, TypeError, /color/],
    [{ primary: null }, TypeError, /color/],
    [{ primary: "verde" }, RangeError, /hexadecimal inválido/],
    [{ text: { r: 2, g: 0, b: 0 } }, RangeError, /entre 0 y 1/],
    [{ font: 5 }, TypeError, /fuente del tema debe ser texto/],
    [{ font: "Arial" }, RangeError, /Fuente estándar no admitida/],
    [{ fontSize: "12" }, TypeError, /tamaño de fuente del tema debe ser un número/],
    [{ fontSize: 0 }, RangeError, /tamaño de fuente del tema debe ser mayor que cero/],
    [{ fontSize: NaN }, RangeError, /número finito/],
  ];
  for (const [theme, type, message] of invalid) {
    assert.throws(() => new PDF({ theme }), error => error instanceof type && message.test(error.message), JSON.stringify(theme));
  }
});

test("theme: modificar el objeto después no afecta al documento", () => {
  const theme = { primary: { ...rgb(1, 0, 0) }, text: NAVY, font: "Courier", fontSize: 9 };
  const doc = themed(theme);
  doc.heading("Titular");
  doc.text("Normal");
  const before = doc.toBytes();
  theme.primary.r = 0;
  Object.assign(theme, { text: GREEN, font: "Times-Roman", fontSize: 20 });
  assert.deepEqual(doc.toBytes(), before);
  assert.equal(inspect(doc).color("Titular"), RED);
});
