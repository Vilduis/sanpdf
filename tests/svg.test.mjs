import assert from "node:assert/strict";
import test from "node:test";
import { PDF } from "sanpdf";
import { latin1, near, textItems } from "./helpers/common.mjs";
import { readPages, renderPage } from "./helpers/reader.mjs";
import { placements, single, svg } from "./helpers/svg.mjs";

const square = svg('<rect width="100" height="50" fill="red"/>', 'width="100" height="50"');
const newDocument = () => new PDF({ size: [400, 400], margin: 0, compress: false });

function sizeOf(content, adjust = builder => builder) {
  const doc = newDocument();
  adjust(doc.svg(content));
  const [{ width, height }] = placements(doc.toBytes());
  return [width, height].map(value => Math.round(value * 100) / 100);
}

test("svg(): el tamaño natural usa 1 px = 0.75 pt y admite unidades", () => {
  assert.deepEqual(sizeOf(square), [75, 37.5]);
  assert.deepEqual(sizeOf(svg("", 'width="100px" height="50px"')), [75, 37.5]);
  assert.deepEqual(sizeOf(svg("", 'width="72pt" height="36pt"')), [72, 36]);
  assert.deepEqual(sizeOf(svg("", 'width="1in" height="25.4mm"')), [72, 72]);
  assert.deepEqual(sizeOf(svg("", 'width="2.54cm" height="1in"')), [72, 72]);
  assert.deepEqual(sizeOf(svg("", 'viewBox="0 0 200 100"')), [150, 75]);
  assert.deepEqual(sizeOf(svg("", 'width="100%" height="100%" viewBox="0 0 200 100"')), [150, 75]);
  assert.deepEqual(sizeOf(svg("", 'width="100" viewBox="0 0 200 100"')), [75, 37.5]);
  assert.deepEqual(sizeOf(svg("", 'height="100" viewBox="0 0 200 100"')), [150, 75]);
});

test("svg(): width y height conservan la proporción y se reduce si no cabe", () => {
  assert.deepEqual(sizeOf(square, builder => builder.width(200)), [200, 100]);
  assert.deepEqual(sizeOf(square, builder => builder.height(30)), [60, 30]);
  assert.deepEqual(sizeOf(square, builder => builder.width(200).height(40)), [80, 40]);
  assert.deepEqual(sizeOf(square, builder => builder.width(1000)), [400, 200]);
  assert.deepEqual(sizeOf(svg("", 'width="100" height="2000"')), [20, 400]);
  assert.throws(() => new PDF().svg(square).width(0), /El ancho del SVG debe ser mayor que cero/);
  assert.throws(() => new PDF().svg(square).height(-1), /El alto del SVG/);
});

test("svg(): alineación, columnas y at()", () => {
  const doc = newDocument();
  doc.svg(square).width(100).alignLeft();
  doc.svg(square).width(100).alignCenter();
  doc.svg(square).width(100).alignRight();
  const [left, right] = doc.columns("*", "*");
  left.svg(square);
  right.svg(square).width(500);
  doc.at(30, 300).svg(square).height(10);
  const found = placements(doc.toBytes());
  assert.deepEqual(found.slice(0, 3).map(item => item.x), [0, 150, 300]);
  assert.equal(found[3].x, 0);
  assert.equal(found[3].width, 75);
  assert.ok(found[4].x > 200 && found[4].width < 200);
  assert.deepEqual(found[5], { width: 20, height: 10, x: 30, y: 90 });
});

test("svg(): el mismo contenido se escribe una sola vez, también en el encabezado de cada página", async () => {
  const doc = new PDF({ size: [200, 200], margin: 20, compress: false });
  doc.header().svg(square).width(40);
  for (let i = 0; i < 6; i++) doc.svg(square);
  const bytes = doc.toBytes();
  assert.ok(doc.pageCount > 1);
  assert.equal(latin1(bytes).match(/\/Subtype \/Form/g).length, 1);
  const last = await renderPage(bytes, doc.pageCount);
  assert.ok(near(last.pixel(30, 25), [255, 0, 0], 3));
  assert.deepEqual(doc.toBytes(), bytes);
});

test("svg(): los SVG distintos no comparten objeto y el documento con compresión también se lee", async () => {
  const doc = new PDF();
  doc.svg(square);
  doc.svg(svg('<text y="20">segundo</text>'));
  const bytes = doc.toBytes();
  assert.doesNotMatch(latin1(bytes), /\(segundo\)|<0x/);
  assert.equal(latin1(bytes).match(/\/Subtype \/Form/g).length, 2);
  assert.deepEqual((await textItems(bytes)).map(item => item.str), ["segundo"]);
});

test("svg(): pasa entero a la página siguiente cuando no cabe", async () => {
  const doc = new PDF({ size: [200, 200], margin: 10 });
  doc.text("antes");
  doc.space(120);
  doc.svg(svg('<text y="40">gráfico</text>', 'width="100" height="100"'));
  const pages = await readPages(doc.toBytes());
  assert.deepEqual(pages.map(page => page.text), ["antes", "gráfico"]);
});

test("svg(): los errores salen en la propia llamada", () => {
  const doc = new PDF();
  for (const value of [undefined, null, 5, new Uint8Array(3)]) {
    assert.throws(() => doc.svg(value), { name: "TypeError", message: /El contenido de svg\(\) debe ser texto/ });
    assert.throws(() => doc.at(0, 0).svg(value), TypeError);
    assert.throws(() => doc.footer().svg(value), TypeError);
  }
  assert.equal(doc.pageCount, 1);
});

test("svg(): XML mal formado", () => {
  const broken = [
    "", "hola", "<html></html>", "<svg", "<svg></g>", "<svg><g></svg>", "<svg/><svg/>", "<svg a=1/>",
    '<svg a="1" a="2"/>', '<svg a="<"/>', "<svg>&nada;</svg>", "<svg>a & b</svg>", "<svg><!-- </svg>",
    '<!DOCTYPE svg [<!ENTITY a "aaaa">]><svg/>', "<svg></svg>sobra",
  ];
  for (const content of broken) {
    assert.throws(() => new PDF().svg(content), { name: "RangeError", message: /SVG mal formado \(línea \d+\)/ }, content);
  }
});

test("svg(): declaración, DOCTYPE, comentarios, CDATA, entidades, prefijos y comillas simples", async () => {
  const content = `\uFEFF<?xml version="1.0"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<!-- logo -->
<s:svg xmlns:s='http://www.w3.org/2000/svg' xmlns:x='http://www.w3.org/1999/xlink' xmlns:i='urn:otro' width='200' height='60'>
  <i:datos><i:algo/></i:datos>
  <s:defs><s:text id='t' x='10' y='30'>A &amp; B &#233;&#xE9; &lt;<![CDATA[<c>]]>&gt;</s:text></s:defs>
  <s:use x:href='#t' data-nombre='x' aria-hidden='true' class='c' role='img' tabindex='0'/>
</s:svg>`;
  const items = await textItems(single(content, 200, 60));
  assert.equal(items.map(item => item.str).join(""), "A & B éé <<c>>");
});

test("svg(): sin tamaño o con medidas incorrectas", () => {
  const cases = [
    ["", /no tiene tamaño/], ['width="100%" height="100%"', /no tiene tamaño/], ['width="10"', /no tiene tamaño/],
    ['width="0" height="10"', /mayor que cero/], ['width="-5" height="10"', /mayor que cero/],
    ['width="10foo" height="10"', /unidad desconocida/], ['width="ancho" height="10"', /no es una medida/],
    ['viewBox="0 0 0 10"', /viewBox incorrecto/], ['viewBox="0 0 10"', /viewBox incorrecto/],
    ['width="1e999" height="10"', /no es una medida/], ['width="1e9" height="10"', /fuera de rango/],
    ['width="10" height="10" viewBox="0 0 1 1" preserveAspectRatio="xMid"', /preserveAspectRatio incorrecto/],
  ];
  for (const [attributes, message] of cases) {
    assert.throws(() => new PDF().svg(svg("", attributes)), { name: "RangeError", message }, attributes);
  }
});

test("svg(): lo no admitido da un error claro y nunca se omite", () => {
  const cases = [
    ['<filter id="f"/><rect width="9" height="9" filter="url(#f)"/>', "<filter>"],
    ['<rect width="9" height="9" style="mask:url(#m)"/>', "<mask>"],
    ['<line x2="9" y2="9" stroke="red" marker-end="url(#m)"/>', "<marker>"],
    ['<pattern id="p"/><rect width="9" height="9" fill="url(#p)"/>', "<pattern>"],
    ["<foreignObject><div>hola</div></foreignObject>", "<foreignObject>"],
    ['<image href="a.png" width="9" height="9"/>', "<image>"],
    ["<text><textPath href='#a'>x</textPath></text>", "<textPath>"],
    ['<rect width="9" height="9"><animate attributeName="x"/></rect>', "<animate>"],
    ['<animateTransform attributeName="transform"/>', "<animateTransform>"],
    ["<switch><rect/></switch>", "<switch>"],
    ['<rect width="9" height="9" style="mix-blend-mode:multiply"/>', "mix-blend-mode"],
    ['<text style="letter-spacing:2px">x</text>', "letter-spacing"],
    ['<text text-decoration="underline">x</text>', "text-decoration"],
    ['<text rotate="10">x</text>', "rotate"],
    ['<rect width="9" height="9" style="rotate:45deg"/>', "rotate"],
    ['<rect width="9" height="9" style="background:red"/>', "background"],
    ['<style>g rect{fill:red}</style>', "selector CSS"],
    ['<style>rect:first-child{fill:red}</style>', "selector CSS"],
    ['<style>@media print{rect{fill:red}}</style>', "@media"],
    ['<style>@import url(a.css);</style>', "@import"],
    ['<rect width="9" height="9" style="x:4px"/>', "propiedad CSS x"],
    ['<linearGradient id="g" spreadMethod="reflect"><stop stop-color="red"/><stop offset="1"/></linearGradient>'
      + '<rect width="9" height="9" fill="url(#g)"/>', 'spreadMethod="reflect"'],
    ['<rect width="9" height="9" fill="url(http://a.test/g.svg#g)"/>', "referencia externa"],
    ['<text dominant-baseline="nada">x</text>', 'dominant-baseline="nada"'],
  ];
  for (const [body, feature] of cases) {
    assert.throws(() => new PDF().svg(svg(body)), error => error.message.startsWith("El SVG usa ")
      && error.message.includes(feature) && error.message.endsWith("que no se admite. Conviértelo a PNG y usa image()."), body);
  }
});

test("svg(): var() y light-dark() piden colores fijos", () => {
  for (const body of ['<rect width="9" height="9" fill="var(--a, red)"/>',
    '<rect width="9" height="9" style="stroke:light-dark(#000,#fff)"/>',
    '<style>rect{fill:var(--a)}</style><rect width="9" height="9"/>']) {
    assert.throws(() => new PDF().svg(svg(body)), /colores fijos.*generarSVG\(opciones, \{ coloresFijos: true \}\)/, body);
  }
});

test("svg(): referencias rotas y valores incorrectos", () => {
  const cases = [
    ['<rect width="9" height="9" clip-path="url(#no)"/>', /clip-path apunta a "#no"/],
    ['<rect width="9" height="9" fill="url(#no)"/>', /no existe el elemento "#no"/],
    ['<use href="#no"/>', /<use> apunta a "#no"/],
    ['<rect width="9" height="9" fill="rojo"/>', /color desconocido/],
    ['<rect width="-9" height="9"/>', /width no puede ser negativo/],
    ['<path d="L 1 1"/>', /trazado incorrecto/],
    ['<path d="M 1 1 L 2"/>', /trazado incorrecto/],
    ['<path d="M0 0a1 1 0 2 0 1 1"/>', /trazado incorrecto/],
    ['<polygon points="1 2 3"/>', /pares de coordenadas/],
    ['<g transform="girar(3)"/>', /transformación desconocida/],
  ];
  for (const [body, message] of cases) assert.throws(() => new PDF().svg(svg(body)), message, body);
  assert.throws(() => new PDF().svg(svg("<text>日本</text>")), /no se puede mostrar con las fuentes estándar/);
});

test("svg(): las definiciones sin usar y lo oculto no dan error", () => {
  const body = '<title>t</title><desc>d</desc><metadata><x/></metadata><defs><filter id="f"/><mask id="m"/>'
    + '<pattern id="p"/><marker id="k"/></defs><filter id="g"/><g display="none"><image href="a.png"/></g>'
    + '<rect width="9" height="9" filter="none" cursor="pointer" pointer-events="all" style="outline:none;'
    + 'transition:fill 1s;user-select:none;mix-blend-mode:normal"/><style>rect:hover{fill:red}.a .b{cursor:pointer}'
    + "@keyframes x{from{opacity:0}}</style><script>alert(1)</script>";
  assert.doesNotThrow(() => new PDF().svg(svg(body)));
});

test("svg(): las entradas hostiles terminan con un error y sin colgarse", () => {
  const laughs = Array.from({ length: 12 }, (_, i) =>
    `<g id="a${i + 1}">${`<use href="#a${i}"/>`.repeat(10)}</g>`).join("");
  const cases = [
    [`<defs><g id="a0"><rect width="1" height="1"/></g>${laughs}</defs><use href="#a12"/>`, /demasiado complejo/],
    ['<g id="a"><use href="#a"/></g>', /se referencia a sí mismo/],
    ['<use id="a" href="#a"/>', /se referencia a sí mismo/],
    ['<defs><g id="a"><use href="#b"/></g><g id="b"><use href="#a"/></g></defs><use href="#a"/>', /se referencia a sí mismo/],
    ['<clipPath id="c" clip-path="url(#c)"><rect width="1" height="1"/></clipPath><rect width="1" height="1" clip-path="url(#c)"/>',
      /se referencia a sí mismo/],
    ['<linearGradient id="a" href="#b"/><linearGradient id="b" href="#a"/><rect width="9" height="9" fill="url(#a)"/>',
      /se referencian entre sí/],
    [`${"<g>".repeat(5000)}${"</g>".repeat(5000)}`, /niveles anidados/],
    ["<g/>".repeat(100_001), /más de 100000 elementos/],
    [`<text>${"a".repeat(1_000_001)}</text>`, /demasiado complejo/],
    [`<style>${"a{}".repeat(3000)}</style>`, /más de 2000 reglas/],
  ];
  const started = performance.now();
  for (const [body, message] of cases) assert.throws(() => new PDF().svg(svg(body)), message);
  for (const body of [`<g transform="${"a".repeat(100_000)}"/>`, `<path d="M${"1".repeat(100_000)}x"/>`,
    `<style>${".a".repeat(50_000)}!{fill:red}</style>`, `<rect width="1" height="1" fill="rgb(${" ".repeat(100_000)}"/>`]) {
    assert.throws(() => new PDF().svg(svg(body)));
  }
  assert.ok(performance.now() - started < 20_000);
});
