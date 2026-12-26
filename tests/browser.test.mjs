import assert from "node:assert/strict";
import test from "node:test";
import { LayoutError, PDF } from "sanpdf";

function sample() {
  const doc = new PDF({ title: "Descarga" });
  doc.text("Contenido");
  return doc;
}

function simulateBrowser(t, { click = () => {} } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const browser = { attached: new Set(), created: 0, clicks: [], blobs: new Map(), revoked: [] };
  t.mock.method(URL, "createObjectURL", blob => {
    const url = `blob:prueba/${browser.blobs.size + 1}`;
    browser.blobs.set(url, blob);
    return url;
  });
  t.mock.method(URL, "revokeObjectURL", url => { browser.revoked.push(url); });
  globalThis.document = {
    body: { append: link => { browser.attached.add(link); } },
    createElement(tag) {
      browser.created++;
      const link = {
        tag,
        click() {
          browser.clicks.push({ tag, href: link.href, download: link.download, attached: browser.attached.has(link), revoked: browser.revoked.length });
          click();
        },
        remove: () => { browser.attached.delete(link); },
      };
      return link;
    },
  };
  t.after(() => { delete globalThis.document; });
  return browser;
}

test("toBlob(): devuelve al instante un Blob PDF con los mismos bytes que toBytes()", async () => {
  const doc = sample();
  const blob = doc.toBlob();
  assert.ok(blob instanceof Blob);
  assert.equal(blob.type, "application/pdf");
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), doc.toBytes());
});

test("download(): hace clic en un enlace con el nombre indicado y limpia después", async t => {
  const browser = simulateBrowser(t);
  const doc = sample();
  assert.equal(await doc.download("informe.pdf"), undefined);
  const [url] = browser.blobs.keys();
  assert.deepEqual(browser.clicks, [{ tag: "a", href: url, download: "informe.pdf", attached: true, revoked: 0 }]);
  assert.equal(browser.attached.size, 0, "el enlace se quita");
  assert.equal(browser.blobs.get(url).type, "application/pdf");
  assert.deepEqual(new Uint8Array(await browser.blobs.get(url).arrayBuffer()), doc.toBytes());
  assert.deepEqual(browser.revoked, [], "la dirección sigue viva mientras empieza la descarga");
  t.mock.timers.runAll();
  assert.deepEqual(browser.revoked, [url]);
});

test("download(): un error de maquetación o un nombre inválido no dejan restos en la página", async t => {
  const browser = simulateBrowser(t);
  const invalid = new PDF();
  invalid.text("x").lineHeight(1);
  await assert.rejects(() => invalid.download("informe.pdf"), LayoutError);
  for (const name of ["", "  ", undefined, 5]) {
    await assert.rejects(() => sample().download(name), error => error instanceof TypeError && /nombre del archivo/.test(error.message));
  }
  assert.deepEqual([browser.created, browser.blobs.size, browser.attached.size], [0, 0, 0]);
});

test("download(): si el clic falla, quita el enlace y libera la dirección", async t => {
  const browser = simulateBrowser(t, { click: () => { throw new Error("clic bloqueado"); } });
  await assert.rejects(() => sample().download("informe.pdf"), /clic bloqueado/);
  assert.equal(browser.attached.size, 0);
  t.mock.timers.runAll();
  assert.equal(browser.revoked.length, 1);
});

test("download(): fuera del navegador explica que se use save()", async () => {
  await assert.rejects(() => sample().download("informe.pdf"), /solo está disponible en el navegador.*save\(\)/);
});
