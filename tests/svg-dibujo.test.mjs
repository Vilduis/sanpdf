import assert from "node:assert/strict";
import test from "node:test";
import { near } from "./helpers/common.mjs";
import { paint, source, svg } from "./helpers/svg.mjs";

const RED = [255, 0, 0];
const GREEN = [0, 128, 0];
const BLUE = [0, 0, 255];
const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];

async function expectPixels(content, expected, width = 100, height = 100) {
  const at = await paint(content, width, height);
  for (const [x, y, color] of expected) {
    assert.ok(near(at(x, y), color, 8), `(${x}, ${y}) es ${at(x, y)} y se esperaba ${color}`);
  }
}

test("svg: formas básicas con vectores, sin imágenes", async () => {
  const body = '<rect x="5" y="5" width="20" height="20" rx="8" fill="red"/><circle cx="50" cy="15" r="10" fill="blue"/>'
    + '<ellipse cx="80" cy="15" rx="15" ry="6" fill="green"/><line x1="5" y1="40" x2="95" y2="40" stroke="black" stroke-width="4"/>'
    + '<polyline points="5,50 25,50 25,70" fill="none" stroke="red" stroke-width="4"/>'
    + '<polygon points="40,50 60,50 50,70" fill="blue"/><path d="M70 50h20v20h-20z" fill="green"/>';
  await expectPixels(svg(body), [[15, 15, RED], [6, 6, WHITE], [50, 15, BLUE], [41, 6, WHITE], [80, 15, GREEN],
    [80, 23, WHITE], [50, 40, BLACK], [15, 50, RED], [25, 60, RED], [12, 62, WHITE], [50, 56, BLUE], [80, 60, GREEN]]);
  assert.doesNotMatch(source(svg(body)), /\/Subtype \/Image/);
});

test("svg: todos los comandos de trazado, absolutos y relativos, con números pegados", async () => {
  const body = '<path fill="red" d="M10 10H40V40H10Z m40 0h30v30h-30z"/>'
    + '<path fill="blue" d="M10 60C10 50 40 50 40 60S40 90 25 90 10 70 10 60z"/>'
    + '<path fill="green" d="M50 70q10-20 20 0t20 0l0 20-40 0z"/>'
    + '<path fill="black" d="M80 45a5 5 0 0110 0A5 5 0 1180 45m.5.5-3e-1.5"/>';
  await expectPixels(svg(body), [[25, 25, RED], [65, 25, RED], [45, 25, WHITE], [25, 70, BLUE], [70, 80, GREEN],
    [85, 45, BLACK], [85, 41, BLACK], [85, 49, BLACK]]);
});

test("svg: viewBox con origen distinto de cero y preserveAspectRatio", async () => {
  const body = '<rect x="-50" y="-50" width="25" height="50" fill="red"/>';
  const make = ratio => svg(body, `width="100" height="50" viewBox="-50 -50 50 50"${ratio}`);
  await expectPixels(make(""), [[30, 25, RED], [10, 25, WHITE], [55, 25, WHITE]], 100, 50);
  await expectPixels(make(' preserveAspectRatio="xMinYMin meet"'), [[10, 25, RED], [30, 25, WHITE]], 100, 50);
  await expectPixels(make(' preserveAspectRatio="xMaxYMid meet"'), [[55, 25, RED], [45, 25, WHITE]], 100, 50);
  await expectPixels(make(' preserveAspectRatio="none"'), [[40, 25, RED], [60, 25, WHITE]], 100, 50);
  await expectPixels(make(' preserveAspectRatio="xMidYMax slice"'), [[40, 10, RED], [60, 10, WHITE]], 100, 50);
});

test("svg: transformaciones encadenadas", async () => {
  const body = '<g transform="translate(50,50) rotate(90) scale(2)"><rect x="5" y="-5" width="10" height="10" fill="red"/></g>'
    + '<rect width="10" height="10" fill="blue" transform="rotate(180 20 20)"/>'
    + '<rect width="10" height="10" fill="green" transform="matrix(1 0 0 1 70 5) skewX(45)"/>'
    + '<rect y="80" width="10" height="10" transform="skewY(45)translate(10,-10)"/>';
  await expectPixels(svg(body), [[50, 70, RED], [70, 50, WHITE], [35, 35, BLUE], [80, 13, GREEN], [72, 13, WHITE],
    [15, 90, BLACK]]);
});

test("svg: prioridad atributo, hoja y estilo en línea, especificidad y herencia", async () => {
  const body = `<style><![CDATA[
    rect { fill: blue } .a, #nada { fill: green } rect.a.b { fill: red } #z { fill: black } .a { fill: green }
    .fuerte { fill: red !important } * { stroke-width: 0 }
  ]]></style>
  <rect x="0" width="10" height="10" fill="red"/>
  <rect x="20" width="10" height="10" class="a"/>
  <rect x="40" width="10" height="10" class="a b"/>
  <rect x="60" width="10" height="10" class="a b" id="z"/>
  <rect x="80" width="10" height="10" class="a" style="fill: red"/>
  <rect x="0" y="20" width="10" height="10" class="fuerte" style="fill: green"/>
  <g fill="red" color="green"><circle cx="25" cy="25" r="5"/><ellipse cx="45" cy="25" rx="5" ry="5" fill="currentColor"/></g>
  <g style="fill:green"><path d="M60 20h10v10h-10z"/></g>`;
  await expectPixels(svg(body), [[5, 5, BLUE], [25, 5, GREEN], [45, 5, RED], [65, 5, BLACK], [85, 5, RED],
    [5, 25, RED], [25, 25, RED], [45, 25, GREEN], [65, 25, GREEN]]);
});

test("svg: formatos de color", async () => {
  const colors = [["#f00", RED], ["#ff0000ff", RED], ["#f00f", RED], ["rgb(255,0,0)", RED], ["rgb(100% 0% 0%)", RED],
    ["rgba(0, 0, 255, 1)", BLUE], ["hsl(240 100% 50%)", BLUE], ["hsla(0,100%,50%,1)", RED], ["rebeccapurple", [102, 51, 153]],
    ["transparent", WHITE], ["none", WHITE], ["#ff000080", [255, 127, 127]], ["rgb(0 0 0 / 50%)", [127, 127, 127]],
    ["url(#no) blue", BLUE], ["CornflowerBlue", [100, 149, 237]]];
  const body = colors.map(([color], i) => `<rect x="${i * 10}" width="10" height="10" fill="${color}"/>`).join("");
  await expectPixels(svg(body, 'width="150" height="10"'), colors.map(([, color], i) => [i * 10 + 5, 5, color]), 150, 10);
});

test("svg: grosor, extremos, uniones, guiones y regla de relleno", async () => {
  const star = "M50 5 79 95 2 40H98L21 95Z";
  await expectPixels(svg(`<path d="${star}" fill="red" fill-rule="evenodd"/>`), [[50, 55, WHITE], [50, 20, RED]]);
  await expectPixels(svg(`<path d="${star}" fill="red"/>`), [[50, 55, RED]]);
  await expectPixels(svg('<path d="M10 50H90" stroke="black" stroke-width="10" stroke-dasharray="20" stroke-dashoffset="-10"/>'
    + '<path d="M20 20H80" stroke="red" stroke-width="10" stroke-linecap="square"/>'),
  [[15, 50, WHITE], [30, 50, BLACK], [50, 50, WHITE], [16, 20, RED], [84, 20, RED]]);
  const code = source(svg('<path d="M10 10L50 90L90 10" fill="none" stroke="black" stroke-width="3" stroke-linecap="round" '
    + 'stroke-linejoin="bevel" stroke-dasharray="4 2 1"/><rect width="9" height="9" fill="none" stroke="red" '
    + 'stroke-miterlimit="7"/><rect width="9" height="9" stroke="red" stroke-width="0"/>'));
  assert.match(code, /3 w\n1 J\n2 j\n\[4 2 1 4 2 1\] 0 d/);
  assert.match(code, /1 w\n0 J\n0 j\n7 M/);
  assert.doesNotMatch(code, /\n0 w\n/);
});

test("svg: la opacidad de un grupo no se suma donde los hijos se solapan", async () => {
  const body = '<g opacity="0.5"><rect width="60" height="100" fill="black"/><rect x="40" width="60" height="100" fill="black"/></g>';
  await expectPixels(svg(body), [[20, 50, [128, 128, 128]], [50, 50, [128, 128, 128]], [80, 50, [128, 128, 128]]]);
  assert.match(source(svg(body)), /\/S \/Transparency/);
  const shape = svg('<rect x="20" y="20" width="60" height="60" fill="black" stroke="black" stroke-width="20" opacity="0.5"/>');
  await expectPixels(shape, [[15, 50, [128, 128, 128]], [25, 50, [128, 128, 128]], [50, 50, [128, 128, 128]]]);
  const separate = svg('<rect width="100" height="100" fill="black" fill-opacity="0.5" style="opacity:50%"/>');
  await expectPixels(separate, [[50, 50, [191, 191, 191]]]);
});

test("svg: display y visibility", async () => {
  const body = '<rect width="50" height="50" fill="red" display="none"/><g visibility="hidden"><rect x="50" width="50" '
    + 'height="50" fill="red"/><rect y="50" width="50" height="50" fill="blue" visibility="visible"/></g>';
  await expectPixels(svg(body), [[25, 25, WHITE], [75, 25, WHITE], [25, 75, BLUE]]);
});

test("svg: use, symbol y svg anidado", async () => {
  const body = '<defs><g id="g"><rect width="10" height="10"/></g></defs>'
    + '<symbol id="s" viewBox="0 0 10 10"><rect width="20" height="10" fill="blue"/></symbol>'
    + '<use href="#g" x="10" y="10" fill="red"/><use xlink:href="#s" x="40" y="10" width="20" height="20"/>'
    + '<svg x="10" y="50" width="30" height="30" viewBox="0 0 3 3"><rect width="9" height="1" fill="green"/></svg>'
    + '<svg x="60" y="50" width="10" height="10" overflow="visible"><rect width="30" height="10"/></svg>';
  await expectPixels(svg(body), [[15, 15, RED], [50, 20, BLUE], [65, 20, WHITE], [25, 55, GREEN], [45, 55, WHITE],
    [25, 65, WHITE], [85, 55, BLACK]]);
});

test("svg: degradados lineales, heredados, transformados y radiales", async () => {
  const stops = '<stop offset="0" stop-color="red"/><stop offset="50%" style="stop-color:red"/>'
    + '<stop offset="50%" stop-color="blue"/><stop offset="1" stop-color="blue"/>';
  const body = `<linearGradient id="a">${stops}</linearGradient>`
    + '<linearGradient id="b" href="#a" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="40"/>'
    + '<linearGradient id="c" href="#a" gradientTransform="rotate(90 .5 .5)"/>'
    + '<radialGradient id="d"><stop offset=".5" stop-color="green"/><stop offset=".5" stop-color="black"/></radialGradient>'
    + '<rect width="100" height="20" fill="url(#a)"/><rect y="20" width="40" height="20" fill="url(#b)"/>'
    + '<rect x="50" y="20" width="20" height="20" fill="url(#c)"/><circle cx="20" cy="70" r="20" fill="url(#d)"/>'
    + '<line x1="0" y1="95" x2="100" y2="95" stroke="url(#a)" stroke-width="6"/>'
    + '<path d="M60 70H95" stroke-width="20" stroke="url(#a)"/>';
  await expectPixels(svg(body), [[25, 10, RED], [75, 10, BLUE], [20, 25, RED], [20, 35, BLUE], [60, 25, RED],
    [60, 35, BLUE], [20, 70, GREEN], [20, 53, BLACK], [25, 95, WHITE], [70, 70, WHITE]]);
  const stroke = svg(`<linearGradient id="a" gradientUnits="userSpaceOnUse" x2="100">${stops}</linearGradient>`
    + '<path d="M0 50H100" stroke-width="20" stroke="url(#a)"/>');
  await expectPixels(stroke, [[25, 50, RED], [75, 50, BLUE], [25, 30, WHITE]]);
});

test("svg: stop-opacity usa una máscara de luminosidad", async () => {
  const body = '<linearGradient id="a" x2="0" y2="1"><stop offset="0"/><stop offset="1" stop-opacity="0"/></linearGradient>'
    + '<rect width="100" height="100" fill="url(#a)"/>';
  const at = await paint(svg(body));
  assert.ok(at(50, 2)[0] < 20 && at(50, 97)[0] > 235);
  assert.ok(Math.abs(at(50, 50)[0] - 128) < 8);
  assert.match(source(svg(body)), /\/S \/Luminosity/);
  const uniform = '<linearGradient id="a"><stop stop-color="red" stop-opacity=".5"/><stop offset="1" stop-color="red" '
    + 'stop-opacity=".5"/></linearGradient><rect width="100" height="100" fill="url(#a)"/>';
  await expectPixels(svg(uniform), [[50, 50, [255, 127, 127]]]);
  assert.doesNotMatch(source(svg(uniform)), /\/SMask/);
});

test("svg: casos límite de los degradados", async () => {
  const body = '<linearGradient id="vacio"/><linearGradient id="uno"><stop stop-color="red"/></linearGradient>'
    + '<linearGradient id="punto" x2="0"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient>'
    + '<rect width="20" height="20" fill="url(#vacio)"/><rect x="30" width="20" height="20" fill="url(#uno)"/>'
    + '<rect x="60" width="20" height="20" fill="url(#punto)"/>'
    + '<path d="M0 50H100" stroke="url(#uno)" stroke-width="10"/><path d="M0 80H100" stroke="url(#punto)" stroke-width="10"/>';
  await expectPixels(svg(body), [[10, 10, WHITE], [40, 10, RED], [70, 10, BLUE], [50, 50, WHITE], [50, 80, WHITE]]);
});

test("svg: clipPath con varias formas, clip-rule, unidades relativas y recortes anidados", async () => {
  const body = '<clipPath id="union"><circle cx="20" cy="20" r="15"/><path d="M45 35H15V15H45Z"/></clipPath>'
    + '<clipPath id="hueco"><path clip-rule="evenodd" d="M50 0h40v40h-40zM60 10h20v20h-20z"/></clipPath>'
    + '<clipPath id="caja" clipPathUnits="objectBoundingBox"><rect width=".5" height="1"/></clipPath>'
    + '<clipPath id="dentro" clip-path="url(#caja)"><rect y="70" width="100" height="30"/></clipPath>'
    + '<clipPath id="nada"/><clipPath id="usado"><use href="#forma" x="10"/></clipPath><defs><rect id="forma" '
    + 'x="60" y="45" width="10" height="10"/></defs>'
    + '<rect width="48" height="48" fill="red" clip-path="url(#union)"/>'
    + '<rect x="50" width="40" height="40" fill="blue" style="clip-path:url(#hueco)"/>'
    + '<g clip-path="url(#caja)"><rect y="50" width="40" height="15" fill="green"/></g>'
    + '<rect y="70" width="100" height="30" clip-path="url(#dentro)"/>'
    + '<rect x="50" y="45" width="50" height="20" fill="red" clip-path="url(#usado)"/>'
    + '<rect width="100" height="100" clip-path="url(#nada)"/>';
  await expectPixels(svg(body), [[10, 20, RED], [20, 20, RED], [40, 20, RED], [44, 44, WHITE], [55, 20, BLUE],
    [70, 20, WHITE], [10, 57, GREEN], [30, 57, WHITE], [25, 85, BLACK], [75, 85, WHITE], [75, 50, RED], [65, 50, WHITE],
    [95, 5, WHITE]]);
});

test("svg: fragmentos reales de Recharts", async () => {
  const content = svg('<title></title><desc></desc><defs><clipPath id="recharts1-clip"><rect x="65" y="5" height="260" '
    + 'width="430"/></clipPath></defs><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" '
    + 'stop-color="#8884d8"/><stop offset="95%" stop-color="#8884d8" stop-opacity="0"/></linearGradient></defs>'
    + '<g tabindex="-1" class="recharts-zIndex-layer_100" style="outline: none;"><path stroke-width="1" fill="url(#g)" '
    + 'fill-opacity="0.6" height="260" width="430" stroke="none" d="M65,5L495,5L495,265L65,265Z"/></g>'
    + '<path fill="#16a34a" radius="4" d="M 73.6,171.5\n  A 4,4,0,0,1,77.6,167.5\n  L 101.6,167.5\n'
    + '  A 4,4,0,0,1,105.6,171.5\n  L 105.6,265 L 73.6,265 Z"/>',
  'class="recharts-surface" width="500" height="300" viewBox="0 0 500 300" style="width: 100%; height: 100%; display: block;"');
  await expectPixels(content, [[90, 220, [22, 163, 74]], [300, 8, [183, 181, 232]], [300, 262, WHITE], [30, 100, WHITE]],
    500, 300);
});

test("svg: fragmentos reales de ECharts", async () => {
  const content = svg('<rect width="500" height="300" x="0" y="0" fill="none"></rect><g clip-path="url(#zr1-c0)">'
    + '<path d="M250 45A105 105 0 0 1 325.2 76.7L293 108.1A60 60 0 0 0 250 90Z" fill="#5070dd" ecmeta_series_index="0" '
    + 'class="zr2-cls-12"></path></g><defs><clipPath id="zr1-c0"><path d="M0 0l500 0l0 300l-500 0Z" fill="#000">'
    + '</path></clipPath></defs><style ><![CDATA[\n.zr2-cls-12:hover {\ncursor:pointer;\nfill:rgba(88,123,243,1);\n}'
    + "\n]]>\n</style>", 'width="500" height="300" version="1.1" baseProfile="full" viewBox="0 0 500 300"');
  await expectPixels(content, [[270, 60, [80, 112, 221]], [250, 150, WHITE]], 500, 300);
});
