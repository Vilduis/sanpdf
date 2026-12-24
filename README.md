# SanPDF

Librería para generar PDF desde JavaScript y TypeScript, para cualquier tipo de documento:
informes, cartas, contratos, tickets, comprobantes. Usa un motor propio y **no tiene
dependencias de ejecución**; funciona en Node.js y en el navegador.

Una sola API: creas un `PDF`, añades contenido con métodos encadenables y SanPDF calcula
alturas, saltos de página, cabeceras de tabla, encabezados y pies. Cuando necesites control
total, colocas elementos en una posición exacta con `at(x, y)`.

## Instalación

```sh
npm install sanpdf
```

También puedes usar `pnpm add sanpdf`. Incluye tipos TypeScript, es un paquete ESM y se puede
cargar con `import` o con `require` (Node.js 20.19 o superior, o 22.12+).

```js
const { PDF } = require("sanpdf"); // proyectos CommonJS
```

## Inicio rápido

```js
import { PDF } from "sanpdf";

const doc = new PDF({ title: "Mi primer PDF" });

doc.heading("Informe mensual");
doc.text("Resumen de ventas del mes de septiembre.");
doc.table("Producto", "Cantidad", "Importe")
  .widths("*", 70, 90)
  .alignColumns("left", "center", "right")
  .row("Cable HDMI", 2, "S/ 40.00")
  .row("Mouse inalámbrico", 1, "S/ 35.00");

await doc.save("informe.pdf");
```

Ejecútalo con `node informe.mjs`. `save()` solo existe en Node.js; en el navegador usa
`toBytes()` (consulta [Uso en el navegador](#uso-en-el-navegador)).

Ejemplos completos: [pedido](https://github.com/Vilduis/sanpdf/blob/main/examples/api.mjs)
y [carta](https://github.com/Vilduis/sanpdf/blob/main/examples/carta.mjs).

## Cómo se organiza

Todo sale del mismo objeto `PDF`, en tres niveles que puedes mezclar:

1. **Flujo:** `heading`, `text`, `list`, `table`, `image`, `qr`, `divider`, `space`, `pageBreak`.
   El contenido se apila hacia abajo y pasa a otra página cuando hace falta.
2. **Diseño:** `header()`, `footer()` y `columns(...)` para encabezados, pies y columnas.
3. **Posición exacta:** `at(x, y)` coloca texto, imágenes, QR, recuadros y líneas donde tú digas.

Los argumentos son variádicos (`columns("*", 90)`, `widths("*", 90)`, `row("a", "b")`), los valores por defecto
son razonables y los errores explican qué corregir.

## Nivel 1: flujo

### Títulos y texto

```js
import { PDF } from "sanpdf";

const doc = new PDF();
doc.heading("Título principal");            // nivel 1: 20 pt, negrita
doc.heading("Sección", 2);                   // nivel 2: 16 pt
doc.heading("Subsección", 3);                // nivel 3: 13 pt
doc.text("Un párrafo normal que se ajusta solo al ancho de la página.");
doc.text("Texto destacado")
  .fontSize(14).bold().italic().color("#1F4788").alignCenter();
doc.text("Con fondo y borde").padding(10).fill("#F0F5FA").border("#1F4788", 1);
doc.text("Dos líneas\nseparadas por un salto").lineHeight(20);
doc.text("Courier").font("Courier");
```

Métodos de `text()` (y de `heading()`): `fontSize`, `lineHeight`, `font`, `bold`, `italic`,
`color`, `alignLeft`, `alignCenter`, `alignRight`, `padding`, `fill` (fondo),
`border(color, grosor?)`, `keepTogether`, `link(url)` y `bookmark(título?)`. Cada método valida su
valor al llamarlo.

Los colores son cadenas hexadecimales (`"#1F4788"`, `"#abc"`) o `rgb(r, g, b)` con componentes
entre 0 y 1. `padding` acepta un número o `{ top, right, bottom, left }`. Los párrafos largos
continúan en la página siguiente; `keepTogether()` evita que un bloque se divida. Los espacios
iniciales y repetidos se conservan tal como los escribes; solo se descartan los que quedan en el
punto donde una línea se parte sola. El tabulador equivale a cuatro espacios.

`rgb()` y `hex()` crean un color que puedes reutilizar en cualquier método que lo admita:

```js
import { PDF, hex, rgb } from "sanpdf";

const azul = hex("#1F4788");                  // también "1F4788" o "#abc"
const rojo = rgb(0.8, 0.1, 0.1);              // componentes entre 0 y 1

const doc = new PDF();
doc.text("Título").color(azul);
doc.text("Aviso").color(rojo).border(rojo, 1).padding(6);
```

### Texto enriquecido

Una lista de fragmentos mezcla estilos dentro de un párrafo. Cada fragmento es una cadena o un
`Span` (`{ text, style?, link? }`):

```js
import { PDF } from "sanpdf";

const doc = new PDF();
doc.text([
  "El total es ",
  { text: "S/ 1,250.00", style: { bold: true, color: "#1F4788" } },
  " y se paga en ",
  { text: "soles", style: { italic: true } },
  ". Más información en ",
  { text: "example.com", link: "https://example.com", style: { color: "#1F4788" } },
  ".",
]).fontSize(12);
```

El estilo de un fragmento admite `font`, `bold`, `italic` y `color`; el tamaño, el interlineado
y la alineación son del párrafo.

### Listas

```js
import { PDF } from "sanpdf";

const doc = new PDF();
doc.list("Primer punto", "Segundo punto", ["Con ", { text: "negrita", style: { bold: true } }]);
doc.list("Paso uno", "Paso dos", "Paso tres").ordered();          // 1. 2. 3.
doc.list("Desde cinco", "Seis").ordered(5);
doc.list("Con guion", "Otro").bullet("-").gap(2).indent(18);
doc.list("Nota uno", "Nota dos").style({ fontSize: 9, color: "#555555" });
```

### Tablas

`table(...cabeceras)` crea la tabla con su primera fila de cabecera; `row(...celdas)` añade
filas. Una celda es texto, un número (se muestra limpio: `0.1 * 3` es `0.3`, sin notación científica)
o un objeto `Cell`.

```js
import { PDF } from "sanpdf";

const doc = new PDF({ size: "A4", margin: 40 });
doc.table("Producto", "Cant.", "Importe")
  .widths("*", 60, 90)                             // "*" reparte el resto; los números son puntos
  .alignColumns(undefined, "center", "right")      // undefined conserva la alineación heredada
  .stripedRows()                                   // filas alternadas
  .row("Cable HDMI", 2, "S/ 40.00")
  .row("Mouse", 1, { text: "S/ 35.00", fill: "#FFCC00" })
  .row({ text: "Teclado (envío incluido)", colSpan: 2 }, "S/ 90.00")
  .footerRow({ text: "Total", colSpan: 2 }, "S/ 165.00");
```

- **Cabecera repetida:** si la tabla continúa en otra página, la cabecera se vuelve a dibujar.
  Las filas muy altas se dividen entre páginas por líneas.
- **Más de una fila de cabecera:** `headerRow(...)` añade filas, por ejemplo para agrupar columnas.
- **Celdas combinadas:** `colSpan` y `rowSpan` en `{ text, colSpan, rowSpan }`. Las filas unidas
  por `rowSpan` se mantienen juntas al paginar.
- **Anchos:** sin `widths()`, las columnas se reparten por igual según las celdas de la cabecera
  (o de la primera fila).
- **Totales:** `footerRow(...)` va tras el cuerpo, en negrita y con fondo; no se repite por página y
  nunca queda sola en una página: viaja con la última fila del cuerpo.
- **Estilos:** `style(...)` (toda la tabla), `headerStyle(...)`, `footerStyle(...)`, `padding(...)`,
  `border(color, grosor?)`, `headerFill(color)`, `footerFill(color)` y `stripedRows(color?)`.
  Una celda puede llevar su propio `style` y `fill`, que tienen prioridad. Las celdas se copian al
  añadirlas: cambiar el objeto después no altera el PDF.

```js
import { PDF } from "sanpdf";

const doc = new PDF();
doc.table("Concepto", { text: "Detalle", colSpan: 2 })
  .widths("*", 80, 80)
  .headerRow("", "Cantidad", "Precio")
  .headerStyle({ color: "#FFFFFF" }).headerFill("#1F4788")
  .row("Servicio", 3, "S/ 30.00")
  .row({ text: "Descuento", style: { italic: true } }, 1, "S/ -5.00");
```

### Imágenes

`image(bytes)` recibe el contenido de un archivo JPEG o PNG como `Uint8Array`:

```js
import { readFile } from "node:fs/promises";
import { PDF } from "sanpdf";

const logo = new Uint8Array(await readFile("logo.png"));

const doc = new PDF();
doc.image(logo).width(120).alignCenter();   // el alto conserva la proporción
doc.image(logo).height(40).alignRight();
doc.image(logo).width(200).height(50);      // se ajusta dentro del recuadro sin deformarse
```

Sin tamaño, 1 píxel equivale a 1 punto. Si la imagen no cabe en el ancho disponible o en el alto útil
de la página se reduce proporcionalmente, también con `width` o `height`. En encabezados y pies solo se
limita el ancho, y con `at()` no se reduce. Los JPEG con orientación EXIF (fotos de móvil) se dibujan
derechos.

Los bytes se leen en el momento de llamar a `image()`: modificarlos después no tiene efecto. Si
repites los mismos bytes (el mismo `Uint8Array`), la imagen se incluye una sola vez en el PDF.

### Códigos QR

Los QR se dibujan con vectores: nítidos a cualquier escala. El texto con caracteres no ASCII
(Ñ, €…) se codifica como UTF-8.

```js
import { PDF } from "sanpdf";

const doc = new PDF();
doc.qr("https://example.com/pedidos/0001").size(100).alignRight();
doc.qr("Datos importantes").color("#1F4788").errorCorrection("H");   // L, M (por defecto), Q o H
```

### Separadores, espacios y saltos de página

```js
import { PDF } from "sanpdf";

const doc = new PDF();
doc.text("Primera parte");
doc.divider().color("#CCCCCC").thickness(2);   // línea de ancho completo
doc.space(24);                                 // exactamente 24 pt, sin la separación entre elementos
doc.text("Segunda parte");
doc.pageBreak();                               // continúa en una página nueva
doc.text("Otra página");
doc.gap(8);                                    // separación entre elementos (12 por defecto)
```

`pageBreak()` solo se admite en el contenido principal (no dentro de columnas, encabezados ni
pies) y nunca crea páginas vacías. Dentro de columnas lanza `LayoutError` al generar el documento.
`space()` se omite al inicio de una página.

### Enlaces y marcadores

```js
import { PDF } from "sanpdf";

const doc = new PDF();
doc.heading("Capítulo 1").bookmark();                 // usa el texto como título del marcador
doc.heading("Anexos").bookmark("Anexos y tablas");    // o un título propio
doc.text("Visita nuestro sitio").link("https://example.com");
doc.text(["Escríbenos a ", { text: "hola@example.com", link: "mailto:hola@example.com" }]);
```

Los enlaces admiten `http://`, `https://`, `mailto:` y `tel:`; otros esquemas (`javascript:`, `file:`…) se rechazan. Los marcadores aparecen en el panel lateral
del lector de PDF.

## Nivel 2: diseño

### Encabezado, pie y numeración de página

`header()` y `footer()` devuelven un flujo de sección (con los mismos métodos de arriba) que se repite
en todas las páginas. Solo las secciones tienen `pageNumber()`, que admite `{page}` y `{pages}`:

```js
import { PDF } from "sanpdf";

const doc = new PDF({ margin: 50 });
doc.header().text("Empresa Ejemplo S.A.C.").fontSize(10).color("#666666");
doc.footer().pageNumber("Página {page} de {pages}").fontSize(9).alignCenter();   // formato por defecto
doc.heading("Contenido");
doc.text("…");
```

Varias llamadas a `header()` o `footer()` añaden elementos al mismo encabezado o pie. Dentro de
ellos no existe `pageBreak()`, y `columns()` de una sección devuelve columnas que también admiten
`pageNumber()`.

### Columnas

`columns(...anchos)` reparte el ancho y devuelve un flujo por columna, que puedes desestructurar.
Un número son puntos, `"*"` reparte el espacio restante y `{ weight: n }` da una proporción:

```js
import { PDF } from "sanpdf";

const doc = new PDF();
const [izquierda, derecha] = doc.columns("*", 120);
izquierda.gap(4);
izquierda.text("CLIENTE").bold();
izquierda.text("María López\nAv. Los Álamos 123, Lima");
derecha.text("N.º 0001").alignRight();

// Las columnas se pueden anidar y mezclar proporciones.
const [principal, lateral] = doc.columns({ weight: 2 }, { weight: 1 });
const [a, b] = principal.columns("*", "*");
a.text("Anidada A");
b.text("Anidada B");
lateral.text("Lateral");
```

Una fila de columnas no se divide entre páginas. `gap(n)` en un flujo (documento, columna,
encabezado o pie) cambia la separación entre sus elementos.

## Nivel 3: posición exacta

`at(x, y)` coloca un elemento en la página actual del flujo. Las coordenadas están en puntos desde
la esquina **superior izquierda** (`mm()`, `cm()` e `inch()` convierten a puntos). Lo colocado no
ocupa espacio: el contenido siguiente continúa donde estaba.

```js
import { readFile } from "node:fs/promises";
import { PDF, mm } from "sanpdf";

const logo = new Uint8Array(await readFile("logo.png"));
const doc = new PDF({ margin: mm(20) });

doc.at(mm(20), mm(10)).image(logo).width(mm(30));
doc.at(300, 40).text("Factura\nN.º F001-00000001", { width: 200 }).alignRight().bold();
doc.at(40, 120).box(515, 60).fill("#F0F5FA").border("#1F4788", 1.5);
doc.at(40, 200).line(555, 200).color("#CCCCCC").thickness(0.5);
doc.at(450, 700).qr("https://example.com").size(90);

doc.heading("Documento");   // el flujo sigue su curso
```

| Método | Qué dibuja |
| --- | --- |
| `at(x, y).text(contenido, { width? })` | Texto con los mismos métodos que `text()`. Se ajusta por líneas al `width` indicado o, sin él, hasta el margen derecho de la página. |
| `at(x, y).image(bytes)` | Imagen JPEG o PNG; `width(...)` y `height(...)`. Sin tamaño, 1 píxel = 1 punto. |
| `at(x, y).qr(contenido)` | Código QR; `size`, `color`, `errorCorrection`. |
| `at(x, y).box(ancho, alto)` | Recuadro; `fill(color)` y `border(color, grosor?)`. Sin ninguno, borde negro de 0.5 pt. |
| `at(x, y).line(x2, y2)` | Línea recta hasta (x2, y2); `color` y `thickness`. |

`at()` solo se usa sobre el documento (no en columnas, encabezados ni pies).

## Opciones de `new PDF()`

| Opción | Descripción |
| --- | --- |
| `size` | `"A4"` (por defecto), `"A5"`, `"Letter"`, `"Legal"` o `[ancho, alto]` en puntos. |
| `landscape` | `true` para página horizontal (deja el lado mayor como ancho). |
| `margin` | Margen en puntos: un número o `{ top, right, bottom, left }`. 40 por defecto. |
| `font` | Fuente estándar del texto (`"Helvetica"` por defecto). |
| `fontSize` | Tamaño de fuente en puntos (12 por defecto). |
| `title`, `author`, `subject`, `keywords`, `creator` | Metadatos del documento. |
| `compress` | `false` desactiva la compresión del contenido (útil para inspeccionarlo). `true` por defecto. |

```js
import { PDF, mm } from "sanpdf";

const doc = new PDF({
  title: "Contrato de servicios",
  author: "Empresa Ejemplo S.A.C.",
  size: "Letter",
  landscape: true,
  margin: { top: mm(25), right: mm(20), bottom: mm(25), left: mm(20) },
  font: "Times-Roman",
  fontSize: 11,
});
doc.text("Texto del contrato.");
```

Fuentes disponibles: `Helvetica`, `Times-Roman` y `Courier`, cada una con sus variantes
`-Bold`, `-Oblique` (`-Italic` en Times) y `-BoldOblique` (`-BoldItalic`).

## Salida

```js
import { PDF } from "sanpdf";

const doc = new PDF();
doc.text("Hola");

const bytes = doc.toBytes();   // Uint8Array; puedes llamarlo varias veces
console.log(doc.pageCount);    // páginas que tendrá el documento con el contenido actual
await doc.save("salida.pdf");  // solo Node.js
```

Un documento sin contenido produce una página en blanco.

## Uso en el navegador

Salvo `save()` en Node.js, SanPDF no accede al disco ni a la red: `toBytes()` devuelve un
`Uint8Array`. En una aplicación con un bundler compatible con ESM (por ejemplo, Vite) instala
`sanpdf` e impórtalo como cualquier dependencia. Llama a esta función desde un botón para crear y descargar el PDF:

```js
import { PDF } from "sanpdf";

export function descargarPDF() {
  const doc = new PDF({ title: "Mi documento" });
  doc.heading("¡Hola, España!");

  const blob = new Blob([doc.toBytes()], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "informe.pdf";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
```

Para usar imágenes, obtén sus bytes antes de construir el documento; por ejemplo, con un `File`
de un campo de archivo:

```js
const logo = new Uint8Array(await archivo.arrayBuffer());
doc.image(logo).width(80);
```

`save()` falla con un error claro en el navegador: usa `toBytes()`.

## Utilidades para Perú

Un módulo opcional para documentos peruanos; no cambia el resto de la librería.

```js
import {
  PDF, TipoComprobante, TipoDocumentoIdentidad,
  formatearMonto, montoEnLetras, numeroEnLetras, validarRUC, validarDNI, textoQRSunat,
} from "sanpdf";

formatearMonto(1234.5);                         // "S/ 1,234.50"
formatearMonto(-8, { moneda: "USD" });          // "US$ -8.00"
formatearMonto(1234.5, { simbolo: false });     // "1,234.50"
montoEnLetras(1250.5);                          // "MIL DOSCIENTOS CINCUENTA CON 50/100 SOLES"
montoEnLetras(10, { moneda: "USD", conector: "Y" });
numeroEnLetras(21);                             // "VEINTIUNO"
validarRUC("20131312955");                      // true (formato, prefijo y dígito verificador)
validarDNI("12345678");                         // true (8 dígitos)

const doc = new PDF();
doc.qr(textoQRSunat({
  rucEmisor: "20131312955",
  tipoComprobante: TipoComprobante.FACTURA,      // "01"
  serie: "F001",
  numero: 1,
  igv: 18,
  total: 118,
  fechaEmision: "2026-09-26",                    // "AAAA-MM-DD" o un Date
  tipoDocumentoAdquirente: TipoDocumentoIdentidad.DNI,
  numeroDocumentoAdquirente: "12345678",
})).size(90);
```

`TipoComprobante` ofrece `FACTURA`, `BOLETA`, `NOTA_CREDITO` y `NOTA_DEBITO`;
`TipoDocumentoIdentidad` ofrece `SIN_DOCUMENTO`, `DNI`, `CARNET_EXTRANJERIA`, `RUC` y `PASAPORTE`.
Los montos se redondean al céntimo (`1.005` → `1.01`). `textoQRSunat()` valida el RUC, la serie,
el número y la fecha, y lanza un error si algo es inválido.

## Errores

Los errores de composición son `LayoutError`: su mensaje y su propiedad `path` indican dónde está
el problema con una ruta que empieza en `documento`:

```js
import { PDF, LayoutError } from "sanpdf";

const doc = new PDF({ size: [200, 200], margin: 20 });
doc.columns(100, 100);   // no caben dos columnas de 100 pt en 160 pt útiles

try {
  doc.toBytes();
} catch (error) {
  if (error instanceof LayoutError) console.error(error.message);   // error.path: "documento.content.column[1]"
  else throw error;
}
```

Los argumentos inválidos (colores, tamaños negativos, niveles de título, opciones de `new PDF()`…)
lanzan `TypeError` o `RangeError` en la propia llamada, con mensajes en español. Los problemas de
maquetación se detectan al generar el documento y lanzan `LayoutError`. Un elemento indivisible más alto que
la página (un código QR o una fila de columnas, por ejemplo; las imágenes del contenido se reducen), un
texto con caracteres fuera de WinAnsi o con caracteres de control también lanzan un error en lugar
de generar un PDF incorrecto. Una imagen dañada o en un formato no admitido lanza `Error` al llamar a
`image()`.

## Ejemplo completo: factura

```js
import { PDF, TipoComprobante, TipoDocumentoIdentidad, formatearMonto, montoEnLetras, mm, textoQRSunat } from "sanpdf";

const emisor = { ruc: "20131312955", nombre: "Empresa Ejemplo S.A.C.", direccion: "Av. Los Álamos 123, Lima" };
const cliente = { dni: "12345678", nombre: "María López Torres", direccion: "Jr. Las Flores 456, Lima" };
const items = [
  { descripcion: "Cable HDMI 2 m", cantidad: 2, precio: 20 },
  { descripcion: "Mouse inalámbrico", cantidad: 1, precio: 35 },
  { descripcion: "Teclado mecánico", cantidad: 1, precio: 90 },
];

const total = items.reduce((suma, item) => suma + item.cantidad * item.precio, 0);
const igv = Math.round(total / 1.18 * 0.18 * 100) / 100;
const azul = "#1F4788";

const doc = new PDF({
  title: "Factura F001-00000001",
  author: emisor.nombre,
  size: "A4",
  margin: mm(15),
  fontSize: 10,
});

// Encabezado repetido y pie con numeración.
const [marca, comprobante] = doc.header().columns("*", 170);
marca.text(emisor.nombre).fontSize(16).bold().color(azul);
marca.text(`${emisor.direccion}\nRUC ${emisor.ruc}`).fontSize(9).color("#555555");
comprobante.text(`FACTURA ELECTRÓNICA\nF001-00000001`).bold().alignCenter().padding(8).border(azul, 1);
doc.footer().pageNumber("Página {page} de {pages}").fontSize(8).alignCenter().color("#777777");

// Datos del cliente.
doc.gap(14);
doc.heading("Datos del cliente", 3).color(azul).bookmark();
const [datos, fecha] = doc.columns("*", 170);
datos.gap(3);
datos.text(["Cliente: ", { text: cliente.nombre, style: { bold: true } }]);
datos.text(`DNI: ${cliente.dni}\nDirección: ${cliente.direccion}`);
fecha.text("Fecha de emisión: 26/09/2026\nMoneda: Soles").alignRight();

// Detalle: la cabecera se repite si la tabla ocupa varias páginas.
const tabla = doc.table("Descripción", "Cant.", "P. unit.", "Importe")
  .widths("*", 50, 80, 90)
  .alignColumns("left", "center", "right", "right")
  .stripedRows()
  .headerFill(azul).headerStyle({ color: "#FFFFFF" });
for (const item of items) {
  tabla.row(item.descripcion, item.cantidad, formatearMonto(item.precio), formatearMonto(item.cantidad * item.precio));
}
tabla
  .footerRow({ text: "IGV (18%)", colSpan: 3 }, formatearMonto(igv))
  .footerRow({ text: "TOTAL", colSpan: 3 }, formatearMonto(total))
  .footerStyle({ color: azul });

// Leyenda con el monto en letras, QR de SUNAT y firma.
doc.text(["SON: ", { text: montoEnLetras(total), style: { bold: true } }]).keepTogether();
const [notas, qr] = doc.columns("*", 100);
notas.gap(6);
notas.text("Representación impresa de la factura electrónica. Consulta su validez en el portal de SUNAT.")
  .fontSize(8).color("#555555");
notas.text("Gracias por su compra.").bold();
qr.qr(textoQRSunat({
  rucEmisor: emisor.ruc,
  tipoComprobante: TipoComprobante.FACTURA,
  serie: "F001",
  numero: 1,
  igv,
  total,
  fechaEmision: "2026-09-26",
  tipoDocumentoAdquirente: TipoDocumentoIdentidad.DNI,
  numeroDocumentoAdquirente: cliente.dni,
})).size(90).alignRight();

await doc.save("factura.pdf");
```

## Límites y compatibilidad

### Paquete y salida

- Paquete ESM con JavaScript compilado (ES2022) y declaraciones TypeScript en `dist/`.
  Desde CommonJS se carga con `require("sanpdf")`, que Node.js admite para módulos ESM desde las
  versiones 20.19 y 22.12.
- Sin dependencias de ejecución ni servicios externos; la salida es un `Uint8Array`.
- Genera PDF 1.7. No declara conformidad PDF/A ni PDF/UA.
- El documento completo se construye en memoria y la exportación es determinista.
- `toBytes()` no modifica el documento: puedes seguir añadiendo contenido y exportar de nuevo.

### Medidas y colores

- Todas las medidas son puntos: 72 puntos = 1 pulgada. `mm()`, `cm()` e `inch()` convierten.
- El origen está arriba a la izquierda; `x` crece hacia la derecha y `y` hacia abajo.
- Los tamaños de página deben ser positivos y no superar 14400 puntos por dimensión.
- Los números no pueden ser `NaN` ni infinitos; los grosores y tamaños deben ser positivos.

### Texto y fuentes

- Se admiten las doce fuentes estándar de PDF (Helvetica, Times y Courier). No se incrustan:
  el lector del PDF usa su propia versión.
- El texto es seleccionable y usa la codificación WinAnsi: admite español, acentos, ñ, signos
  de apertura, euro y otros caracteres occidentales. Los emojis y las escrituras fuera de esa
  codificación producen un error explícito. Los metadatos aceptan Unicode.
- Se normalizan los acentos descompuestos (también entre fragmentos) y se admiten saltos LF, CRLF y
  CR. El tabulador se convierte en cuatro espacios; los demás caracteres de control se rechazan.
  Los espacios se conservan; solo se descartan los de los saltos de línea automáticos.
- Las palabras más anchas que la línea se dividen por carácter; un carácter que por sí solo no
  cabe produce un error.
- No hay justificación, separación silábica ni control de líneas viudas y huérfanas.

### Formatos de imagen

- JPEG: escala de grises, RGB y CMYK de 8 bits, baseline o progresivo.
- PNG: paleta, escala de grises, RGB, profundidades de hasta 16 bits, entrelazado y
  transparencia (canal alfa o `tRNS`). Los perfiles ICC y la gamma se ignoran.
- Un máximo de 100 megapíxeles por imagen.

### Fuera del alcance actual

SanPDF crea documentos nuevos. No incluye fuentes incrustadas, lectura o edición de PDF
existentes, cifrado ni firmas digitales.

## Desarrollo

```sh
pnpm install
pnpm test           # compila y ejecuta las pruebas
pnpm example        # genera output/ejemplo-api.pdf
pnpm example:carta  # genera output/carta.pdf
pnpm preview output/carta.pdf   # renderiza el PDF a PNG con PDF.js
```

Más comandos: `pnpm build`, `pnpm check` (tipos sin emitir) y `pnpm clean`. Usa Node.js 20.19+ y pnpm.

## Licencia

[MIT](https://github.com/Vilduis/sanpdf/blob/main/LICENSE) © 2026 Vilduis

Las métricas de las fuentes estándar derivan de los AFM de Adobe; el aviso está en [NOTICE](https://github.com/Vilduis/sanpdf/blob/main/NOTICE).
