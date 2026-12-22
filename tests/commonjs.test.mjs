import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

test("CommonJS: require('sanpdf') funciona en proyectos sin ESM", () => {
  const script = `
    const { PDF, montoEnLetras } = require("sanpdf");
    const doc = new PDF();
    doc.text("Hola");
    const bytes = doc.toBytes();
    process.stdout.write(JSON.stringify({ header: Buffer.from(bytes.subarray(0, 5)).toString(), words: typeof montoEnLetras }));
  `;
  const output = execFileSync(process.execPath, ["--input-type=commonjs", "-e", script], {
    cwd: new URL("..", import.meta.url), encoding: "utf8",
  });
  assert.deepEqual(JSON.parse(output), { header: "%PDF-", words: "function" });
});
