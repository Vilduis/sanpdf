import { readFileSync } from "node:fs";
import { withPDF } from "./reader.mjs";

export const jpeg = new Uint8Array(readFileSync(new URL("../fixtures/rojo-azul.jpg", import.meta.url)));

export const latin1 = bytes => Buffer.from(bytes).toString("latin1");

export const near = (actual, expected, tolerance = 40) =>
  actual.every((value, index) => Math.abs(value - expected[index]) <= tolerance);

export const find = (page, text) => page.items.find(item => item.str === text);

export async function textItems(bytes, number = 1) {
  return withPDF(bytes, async reader => {
    const content = await (await reader.getPage(number)).getTextContent();
    return content.items.filter(item => item.str);
  });
}
