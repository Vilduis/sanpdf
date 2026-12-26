import assert from "node:assert/strict";
import test from "node:test";
import { find, near, textItems } from "./helpers/common.mjs";
import { paint, single, source, svg } from "./helpers/svg.mjs";

const SIZE = 'width="200" height="100"';
const items = body => textItems(single(svg(body, SIZE), 200, 100));
const left = item => item.transform[4] / 0.75;
const baseline = item => 100 - item.transform[5] / 0.75;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.05, `${actual} no es ${expected}`);
const fonts = content => [...content.matchAll(/\/BaseFont \/([\w-]+)/g)].map(match => match[1]).sort();

test("svg texto: es texto real en su posición, con text-anchor", async () => {
  const found = await items('<text x="100" y="20">Hola</text><text x="100" y="40" text-anchor="middle">Hola</text>'
    + '<text x="100" y="60" text-anchor="end">Hola</text>');
  const [start, middle, end] = found;
  const width = start.width / 0.75;
  close(left(start), 100);
  close(baseline(start), 20);
  close(left(middle), 100 - width / 2);
  close(left(end), 100 - width);
});

test("svg texto: tspan con x, y, dx y dy en px y em, y listas de posiciones", async () => {
  const found = await items('<text x="10" y="20" font-size="10">a<tspan dx="5" dy="1em">b</tspan><tspan x="50" y="60">c</tspan>'
    + '</text><text x="100 120" y="80">de</text>');
  close(left(found[0]), 10);
  close(left(find({ items: found }, "b")), 20.56);
  close(baseline(find({ items: found }, "b")), 30);
  close(left(find({ items: found }, "c")), 50);
  close(baseline(find({ items: found }, "c")), 60);
  close(left(find({ items: found }, "d")), 100);
  close(left(find({ items: found }, "e")), 120);
});

test("svg texto: espacios colapsados salvo con xml:space=preserve", async () => {
  const text = async body => (await items(body)).map(item => item.str).join("");
  assert.equal(await text('<text y="20">\n   uno \t\n  <tspan>  dos  </tspan>\n  tres   </text>'), "uno dos tres");
  const preserved = source(svg('<text y="20" xml:space="preserve">  uno\tdos </text>'));
  assert.match(preserved, /<2020756E6F20646F7320> Tj/);
  assert.equal(await text('<text y="20"><title>no</title>sí</text>'), "sí");
});

test("svg texto: dominant-baseline y alignment-baseline", async () => {
  const names = ["auto", "alphabetic", "central", "middle", "hanging", "text-before-edge"];
  const found = await items(names.map((name, i) =>
    `<text x="${i * 30}" y="50" font-size="10" dominant-baseline="${name}">x${i}</text>`).join("")
    + '<g dominant-baseline="hanging"><text x="0" y="80" font-size="10" alignment-baseline="middle">z</text></g>');
  [50, 50, 53.465, 52.595, 57.24, 59.05].forEach((expected, i) => close(baseline(find({ items: found }, `x${i}`)), expected));
  close(baseline(find({ items: found }, "z")), 82.595);
});

test("svg texto: familias, negrita y cursiva con las fuentes estándar", () => {
  const body = ['font-family="serif"', 'font-family="Georgia, x" font-weight="bold"', 'font-family="\'Times New Roman\'" '
    + 'font-style="italic"', 'font-family="monospace" font-weight="700"', 'font-family="Consolas" style="font-style:oblique"',
  'font-family="Microsoft YaHei"', 'font-family="sans-serif" font-weight="600" font-style="italic"',
  'style="font: italic bold 12px/14px Courier"'].map(attributes => `<text y="20" ${attributes}>x</text>`).join("");
  assert.deepEqual(fonts(source(svg(body))), ["Courier-Bold", "Courier-BoldOblique", "Courier-Oblique",
    "Helvetica", "Helvetica-BoldOblique", "Times-Bold", "Times-Italic", "Times-Roman"].sort());
});

test("svg texto: paint-order stroke dibuja el halo sin duplicar el texto seleccionable", async () => {
  const body = '<rect width="200" height="100" fill="blue"/><text x="20" y="70" font-size="60" font-weight="bold" fill="black" '
    + 'stroke="white" stroke-width="8" paint-order="stroke">I</text>';
  assert.deepEqual((await items(body)).map(item => item.str), ["I"]);
  const at = await paint(svg(body, SIZE), 200, 100);
  assert.ok(near(at(28, 50), [0, 0, 0], 8), `relleno ${at(28, 50)}`);
  assert.ok(near(at(22.5, 50), [255, 255, 255], 8), `halo ${at(22.5, 50)}`);
  assert.ok(near(at(10, 50), [0, 0, 255], 8));
});

test("svg texto: contorno, contorno sobre relleno y texto como recorte", async () => {
  const outline = source(svg('<text y="40" fill="none" stroke="red">hola</text>'));
  assert.match(outline, /1 Tr/);
  const both = source(svg('<text y="40" stroke="red">hola</text>'));
  assert.match(both, /2 Tr/);
  const clip = '<clipPath id="c"><text x="10" y="80" font-size="90" font-weight="bold">I</text></clipPath>'
    + '<rect width="200" height="100" fill="red" clip-path="url(#c)"/>';
  const at = await paint(svg(clip, SIZE), 200, 100);
  assert.ok(near(at(22, 50), [255, 0, 0], 8), `${at(22, 50)}`);
  assert.ok(near(at(100, 50), [255, 255, 255], 8));
});

test("svg texto: degradado, fuente heredada y halo semitransparente", async () => {
  const body = '<linearGradient id="g"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient>'
    + '<g font-size="40" font-weight="bold"><text x="5" y="60" fill="url(#g)">IIIIII</text></g>';
  const at = await paint(svg(body, SIZE), 200, 100);
  const first = at(10, 45);
  assert.ok(first[0] > 200 && first[2] < 60, `${first}`);
  const halo = '<text x="20" y="70" font-size="60" stroke="black" stroke-opacity=".5" stroke-width="8" fill="white" '
    + 'style="paint-order:stroke fill">I</text>';
  assert.match(source(svg(halo, SIZE)), /\/S \/Luminosity/);
});
