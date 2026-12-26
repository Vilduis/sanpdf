import { PDF } from "sanpdf";
import { latin1 } from "./common.mjs";
import { renderPage } from "./reader.mjs";

const POINTS_PER_PIXEL = 0.75;

export const svg = (body, attributes = 'width="100" height="100"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${attributes}>${body}</svg>`;

export function single(content, width = 100, height = 100) {
  const doc = new PDF({ size: [width * POINTS_PER_PIXEL, height * POINTS_PER_PIXEL], margin: 0, compress: false });
  doc.at(0, 0).svg(content);
  return doc.toBytes();
}

export async function paint(content, width = 100, height = 100) {
  const page = await renderPage(single(content, width, height), 1, 1 / POINTS_PER_PIXEL);
  return (x, y) => page.pixel(x * POINTS_PER_PIXEL, y * POINTS_PER_PIXEL);
}

export const source = content => latin1(single(content));

export function placements(bytes) {
  const text = latin1(bytes);
  const boxes = [...text.matchAll(/\/Subtype \/Form\n\/BBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
  const found = text.matchAll(/q\n([\d.]+) 0 0 ([\d.]+) ([\d.-]+) ([\d.-]+) cm\n\/Fm(\d+) Do/g);
  return [...found].map(([, a, d, x, y, number]) => {
    const [, width, height] = boxes[Number(number) - 1];
    return { width: a * width, height: d * height, x: Number(x), y: Number(y) };
  });
}
