import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PDF, formatearMonto, mm } from "sanpdf";

// Cambia los datos: el motor ajusta las alturas y resuelve los saltos de página.
const articulos = Array.from({ length: 42 }, (_, index) => ({
  descripcion: `Artículo ${String(index + 1).padStart(2, "0")} - Material de oficina`,
  cantidad: index % 3 + 1,
  precioCentimos: 1250 + index * 100,
}));
const dinero = centimos => formatearMonto(centimos / 100);
const azul = "#1F4788";
const suave = "#F0F5FA";

export function createExample() {
  const doc = new PDF({
    title: "Ejemplo de la API de SanPDF",
    author: "SanPDF",
    subject: "Documento compuesto con columnas, tablas y paginación",
    size: "A4",
    margin: mm(15),
    fontSize: 11,
  });

  // El encabezado se repite en todas las páginas.
  const [marca, pedido] = doc.header().columns("*", "*");
  marca.text("SanPDF").fontSize(24).bold().color(azul);
  pedido.text("PEDIDO DE EJEMPLO\nN.º 0001").alignRight();

  doc.gap(16);
  doc.heading("Resumen del pedido", 2).color(azul).bookmark();

  const [cliente, fecha] = doc.columns("*", "*");
  cliente.gap(4);
  cliente.text("CLIENTE").bold().color(azul);
  cliente.text("María López\nAv. Los Álamos 123, Lima");
  fecha.gap(4);
  fecha.text("FECHA Y MONEDA").bold().color(azul);
  fecha.text("26/09/2026\nSoles peruanos");

  doc.text("Documento de demostración con datos ficticios. Puedes cambiar los textos "
    + "y agregar artículos: SanPDF ajusta el contenido automáticamente.")
    .padding(12).fill(suave);

  // * recibe el ancho restante; las cantidades e importes usan anchos fijos.
  // La cabecera se repite cuando la tabla continúa en otra página.
  const tabla = doc.table("Descripción", "Cant.", "Importe").widths("*", 60, 90);
  for (const articulo of articulos) {
    tabla.row(
      articulo.descripcion,
      { text: String(articulo.cantidad), style: { align: "center" } },
      { text: dinero(articulo.cantidad * articulo.precioCentimos), style: { align: "right" } },
    );
  }

  const total = articulos.reduce((sum, articulo) => sum + articulo.cantidad * articulo.precioCentimos, 0);
  // Un párrafo puede mezclar estilos: el tamaño y la alineación son del párrafo.
  doc.text(["Total a pagar: ", { text: dinero(total), style: { bold: true, color: azul } }])
    .fontSize(16).alignRight().padding(12).fill(suave).keepTogether();

  doc.divider();
  doc.heading("Observaciones", 2).color(azul).bookmark();
  const [notas, codigo] = doc.columns("*", 90);
  notas.gap(8);
  notas.text(["Este ejemplo usa ", { text: "únicamente", style: { italic: true } },
    " la API pública de SanPDF. Las posiciones, alturas y saltos de página los calcula el motor. "
    + "Los párrafos largos continúan en la siguiente página y las filas de la tabla se dividen solo si no caben en una página."]);
  notas.text(["Consulta tu pedido en ", { text: "example.com/pedidos/0001", link: "https://example.com/pedidos/0001", style: { color: azul } }]);
  // El QR se dibuja con vectores: nítido a cualquier escala y sin imágenes.
  codigo.qr("https://example.com/pedidos/0001").size(90).alignRight();
  doc.text("¡Gracias por tu pedido!").bold().alignCenter();

  doc.footer().pageNumber("Página {page} de {pages}").fontSize(9).alignCenter();
  return doc;
}

// Guardar en disco es cosa de la aplicación: save() solo escribe el archivo.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const doc = createExample();
  await mkdir(new URL("../output/", import.meta.url), { recursive: true });
  await doc.save(fileURLToPath(new URL("../output/ejemplo-api.pdf", import.meta.url)));
  console.log(`Generado output/ejemplo-api.pdf (${doc.pageCount} páginas).`);
}
