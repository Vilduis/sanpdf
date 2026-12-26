import assert from "node:assert/strict";
import test from "node:test";
import { crearInforme } from "../examples/frameworks/informe.js";
import { GET } from "../examples/frameworks/next-route.js";
import { withPDF } from "./helpers/reader.mjs";

test("ejemplos por framework: el informe compartido muestra las ventas y su total", async () => {
  const doc = crearInforme([{ producto: "Teclado", total: 350 }, { producto: "Monitor", total: 1280.5 }]);
  await withPDF(doc.toBytes(), async (reader) => {
    const content = await (await reader.getPage(1)).getTextContent();
    const texto = content.items.map((item) => item.str).join(" ");
    for (const fragmento of ["Informe de ventas", "Teclado", "S/ 1,280.50", "S/ 1,630.50"]) {
      assert.ok(texto.includes(fragmento), `falta "${fragmento}"`);
    }
  });
});

test("ejemplos por framework: la ruta de Next.js devuelve un PDF para descargar", async () => {
  const response = GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "application/pdf");
  assert.equal(response.headers.get("Content-Disposition"), 'attachment; filename="informe-ventas.pdf"');
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert.equal(new TextDecoder().decode(bytes.subarray(0, 5)), "%PDF-");
});
