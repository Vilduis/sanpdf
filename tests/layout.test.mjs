import assert from "node:assert/strict";
import test from "node:test";
import { PDF } from "sanpdf";
import { StandardFonts, layoutText, layoutTextBox, measureText } from "./helpers/internal.mjs";
import { withPDF } from "./helpers/reader.mjs";

test("avances AFM coinciden con PDF.js para todos los caracteres WinAnsi y las doce fuentes", async () => {
  const text = Array.from({ length: 94 }, (_, i) => String.fromCharCode(i + 33)).join("")
    + "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"
    + Array.from({ length: 96 }, (_, i) => String.fromCharCode(i + 160)).join("");
  const fonts = Object.values(StandardFonts);
  const doc = new PDF({ margin: 0 });
  fonts.forEach((font, index) => doc.at(20, 30 + 30 * index).text(text).font(font).fontSize(2));
  await withPDF(doc.toBytes(), async (reader) => {
    const content = await (await reader.getPage(1)).getTextContent();
    const lines = new Map();
    for (const item of content.items.filter((item) => item.str)) {
      lines.set(item.transform[5], [...(lines.get(item.transform[5]) ?? []), item]);
    }
    assert.equal(lines.size, fonts.length);
    [...lines.values()].forEach((items, index) => {
      const start = Math.min(...items.map((item) => item.transform[4]));
      const end = Math.max(...items.map((item) => item.transform[4] + item.width));
      const measured = measureText(text, { font: fonts[index], size: 2 });
      assert.ok(Math.abs(end - start - measured.width) < 1e-5, `${fonts[index]}: lector=${end - start}, motor=${measured.width}`);
    });
  });
  assert.ok(measureText("WWW").width > measureText("iii").width * 3);
  assert.equal(measureText("Cafe\u0301").width, measureText("Café").width);
});

test("ajuste de líneas: límite exacto, palabras extensas, saltos explícitos y vacíos", () => {
  const style = { font: StandardFonts.Helvetica, size: 12 };
  const measured = measureText("Hola mundo", style);
  const width = measured.width + measured.leftOverhang + measured.rightOverhang;
  assert.equal(layoutText("Hola mundo", { ...style, width }).lines.length, 1);
  assert.deepEqual(layoutText("Hola mundo", { ...style, width: width - 0.001 }).lines.map((line) => line.text), ["Hola", "mundo"]);
  const long = "Supercalifragilisticoespialidoso";
  const wrapped = layoutText(long, { ...style, width: 30 });
  assert.equal(wrapped.lines.map((line) => line.text).join(""), long);
  assert.ok(wrapped.lines.every((line) => line.width <= 30 - measured.leftOverhang - measured.rightOverhang + 1e-8));
  assert.deepEqual(layoutText("\r\nCafé\r\n\r\nfin\r", { width: 100 }).lines.map((line) => line.text), ["", "Café", "", "fin", ""]);
  assert.equal(layoutText("", { width: 100 }).height, 0);
  assert.equal(layoutText("\n", { width: 100 }).lines.length, 2);
  assert.deepEqual(layoutText("  uno   dos  ", { width: 200 }).lines.map((line) => line.text), ["  uno   dos  "]);
  assert.deepEqual(layoutText("uno dos tres", { width: 200 }).lines.map((line) => line.text), ["uno dos tres"]);
  assert.deepEqual(layoutText("uno   dos   tres", { ...style, width: 40 }).lines.map((line) => line.text), ["uno", "dos", "tres"]);
  assert.equal(layoutText("uno\u00a0dos", { width: 200 }).lines[0].text, "uno\u00a0dos");
});

test("texto colocado con at(): posiciones y ancho contrastados con un lector independiente", async () => {
  const label = "Árbol y pingüino";
  const doc = new PDF({ margin: 0 });
  const padding = { left: 10, right: 15, top: 8, bottom: 12 };
  doc.at(50, 50).text(label, { width: 200 }).padding(padding).alignLeft();
  doc.at(50, 150).text(label, { width: 200 }).padding(padding).alignCenter();
  doc.at(50, 250).text(label, { width: 200 }).padding(padding).alignRight();
  const reference = layoutText(label, { width: 175, size: 12 });
  const textWidth = reference.lines[0].width;
  // La x de cada línea la calcula el motor de texto; aquí se contrasta con lo que lee PDF.js.
  const expectedX = ["left", "center", "right"].map(align => 60 + layoutText(label, { width: 175, size: 12, align }).lines[0].x);
  assert.ok(expectedX[0] < expectedX[1] && expectedX[1] < expectedX[2]);
  assert.ok(Math.abs(expectedX[2] + textWidth - (250 - 15)) < 1, "la línea alineada a la derecha termina en el padding derecho");
  await withPDF(doc.toBytes(), async (reader) => {
    const page = await reader.getPage(1);
    const content = await page.getTextContent();
    const items = content.items.filter((item) => item.str.trim());
    assert.equal(items.length, 3);
    items.forEach((item, index) => {
      assert.ok(Math.abs(item.transform[4] - expectedX[index]) < 1e-6, `x ${item.transform[4]} vs ${expectedX[index]}`);
      assert.ok(Math.abs(item.width - textWidth) < 1e-6);
      const baseline = page.view[3] - item.transform[5];
      assert.ok(Math.abs(baseline - (50 + index * 100 + 8 + reference.ascent)) < 1e-6);
    });
  });
});

test("errores de cajas de texto se detectan antes de dibujar", () => {
  const base = { x: 10, y: 20, width: 100 };
  for (const options of [
    { width: NaN }, { width: 0 }, { width: 1 }, { height: 1 }, { size: 1e-9 },
    { lineHeight: 1 }, { align: "justify" }, { y: Infinity },
  ]) assert.throws(() => layoutTextBox("Ágil", { ...base, ...options }));
  const empty = layoutTextBox("", base);
  assert.equal(empty.height, 0);
  assert.equal(empty.lines.length, 0);
});

test("paginación de un párrafo largo conserva el contenido y respeta márgenes", async () => {
  const doc = new PDF({ size: [250, 140], margin: { top: 15, bottom: 20, left: 18, right: 22 } });
  const text = Array.from({ length: 160 }, (_, i) => `dato${i}`).join(" ");
  doc.text(text).fontSize(11).lineHeight(14);
  assert.ok(doc.pageCount > 3);
  await withPDF(doc.toBytes(), async (reader) => {
    assert.equal(reader.numPages, doc.pageCount);
    const words = [];
    for (let i = 1; i <= reader.numPages; i++) {
      const content = await (await reader.getPage(i)).getTextContent();
      for (const item of content.items.filter((item) => item.str.trim())) {
        words.push(item.str);
        assert.ok(item.transform[4] >= 18 - 1e-6);
        assert.ok(item.transform[4] + item.width <= 228 + 1e-6);
        const baseline = 140 - item.transform[5];
        assert.ok(baseline >= 15 && baseline <= 120);
      }
    }
    assert.equal(words.join(" ").replace(/ +/g, " "), text);
  });
});

test("flujo: las líneas vacías conservan su altura", async () => {
  const doc = new PDF({ size: [200, 200], margin: 10 });
  doc.text("A\n\nB");
  await withPDF(doc.toBytes(), async (reader) => {
    const { items } = await (await reader.getPage(1)).getTextContent();
    const y = (text) => items.find((item) => item.str === text).transform[5];
    // La línea vacía ocupa su interlineado: B queda dos interlineados por debajo de A.
    const { lineHeight } = layoutText("A", { width: 100, size: 12 });
    assert.ok(Math.abs(y("A") - y("B") - 2 * lineHeight) < 1e-6);
  });
});
