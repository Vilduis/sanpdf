import { PDF, formatearMonto } from "sanpdf";

export function crearInforme(ventas) {
  const doc = new PDF({ title: "Informe de ventas", theme: { primary: "#1f4788" } });
  doc.heading("Informe de ventas");
  doc.text("Resumen de las ventas por producto.");

  const tabla = doc.table("Producto", "Total").widths("*", 120).alignColumns("left", "right");
  for (const { producto, total } of ventas) tabla.row(producto, formatearMonto(total));
  tabla.footerRow("Total", formatearMonto(ventas.reduce((suma, venta) => suma + venta.total, 0)));

  return doc;
}
