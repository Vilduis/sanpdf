# Historial de cambios

## 2.0.0

### Cambios incompatibles

- **API única:** todo se hace con `new PDF(opciones)`. Se eliminan `PDF.create()`, `page(callback)`,
  `toDocument()`, `column()`, `row()`, `item()`, `qrCode()`, `sectionGap()`, `landscape()` y
  `portrait()` como métodos (la orientación horizontal ahora es la opción `landscape: true`).
  Usa `columns(...anchos)` en lugar de `column()`/`row()`, `qr()` en lugar de `qrCode()` y
  `gap()` en lugar de `sectionGap()`.
- Dejan de exportarse `PDFDocument`, `PDFPage`, `PageLayout`, `loadImage`, `measureText`,
  `layoutText`, `layoutTextBox`, y `StandardFonts` y `PageSizes` como valores. Las fuentes se
  indican por su nombre (`"Helvetica-Bold"`) y los tamaños por nombre o `[ancho, alto]`.
  Los tipos `StandardFont`, `PageSize` y `PageSizeName` siguen disponibles.
- `image()` recibe directamente los bytes del archivo JPEG o PNG.
- **Requisitos:** Node.js 20.19+ o 22.12+ (antes 18+), necesario para `require` de módulos ESM.
- **Vocabulario único:** `TableBuilder.columns()` pasa a `widths()`; el fondo se llama `fill` en todas
  partes (`text().fill()`, `Cell.fill`, `headerFill()`, `footerFill()`, `at().box().fill()`); los bordes
  son `border(color, grosor?)` con 0.5 pt por defecto (texto, tabla y `at().box()`); `thickness` queda
  solo para líneas (`divider()` y `at().line()`, 1 pt).
- **Una sola forma de dar estilo al texto:** `text().style({ ... })` desaparece; usa `fontSize`,
  `lineHeight`, `font`, `bold`, `italic`, `color` y `alignLeft/Center/Right`. `style()` se mantiene
  donde no se puede encadenar (`Cell.style`, `table().style/headerStyle/footerStyle`, `list().style`).
- `header()` y `footer()` devuelven un `SectionBuilder` (con `pageNumber()`, sin `pageBreak()`); el
  documento y sus columnas ya no tienen `pageNumber()`.
- `space(h)` ocupa exactamente `h`: ya no suma la separación entre elementos antes ni después.
- Los enlaces solo admiten `http`, `https`, `mailto` y `tel`.
- `textoQRSunat()`: `tipoComprobante` y `tipoDocumentoAdquirente` deben ser códigos de los catálogos
  (`TipoComprobante`, `TipoDocumentoIdentidad`); `igv` y `total` tienen el mismo límite que
  `formatearMonto()` (999 999 999 999.99) y se rechazan fechas con año menor que 1000.
- Los valores inválidos (`gap`, `space`, colores, fuentes, enlaces, `heading(nivel)`, opciones de `new PDF()`…)
  lanzan `TypeError` o `RangeError` en la propia llamada, no al exportar. Los errores de maquetación
  siguen siendo `LayoutError` con ruta.
- Los espacios iniciales y repetidos del texto se conservan; el tabulador equivale a cuatro espacios.
  Los caracteres fuera de WinAnsi y los de control tienen mensajes propios.

### Novedades

- `heading(texto, nivel)`: títulos en negrita de nivel 1, 2 o 3.
- `columns(...anchos)`: devuelve el flujo de cada columna para desestructurarlo; admite columnas
  anidadas y anchos fijos, `"*"` o `{ weight }`.
- `at(x, y)`: posición exacta (`text`, `image`, `qr`, `box`, `line`) en puntos desde la esquina
  superior izquierda, sin ocupar espacio en el flujo.
- `save(ruta)` (solo Node.js) y `pageCount`.
- Métodos variádicos: `table(...cabeceras)`, `row(...celdas)`, `list(...elementos)`,
  `columns(...anchos)`, `alignColumns(...)`.
- Celdas numéricas en tablas: `row("Cable", 2, 40)`.
- Caché de imágenes: los mismos bytes repetidos se incluyen una sola vez en el PDF.
- Un documento vacío produce una página en blanco.
- `pageBreak()`: continúa el contenido en una página nueva, sin crear páginas vacías.
- `list()`: listas con viñetas o numeradas (`ordered()`, `bullet()`, `indent()`, `gap()`).
- Tablas: `alignColumns()`, `stripedRows()`, `fill` por celda, filas de totales con
  `footerRow()`, `footerStyle()` y `footerFill()`, y `border(color, grosor)`.
  Celdas combinadas con `colSpan` y `rowSpan`, y `headerRow()` para filas de cabecera adicionales.
  Las filas unidas por `rowSpan` se mantienen juntas al paginar.
- Texto: `border(color, grosor)` admite el grosor del borde.
- Números en celdas sin ruido decimal ni notación científica (`0.1 * 3` → `0.3`); `NaN` e infinitos se rechazan.
- Tablas sin `widths()` reparten el ancho por igual entre las columnas de la cabecera o la primera fila.
- `footerRow()` nunca queda sola en una página: viaja con la última fila del cuerpo.
- `at(x, y).text()` sin `width` ajusta las líneas hasta el margen derecho del documento y admite
  alineación centrada o a la derecha.
- Imágenes más anchas que el espacio disponible se reducen proporcionalmente en lugar de fallar.
- JPEG con orientación EXIF (1–8): se dibujan derechos y el layout usa la proporción ya girada.
- QR con caracteres no ASCII: se declara el ECI 26 (UTF-8) para que los lectores los interpreten bien.
  El contenido ASCII (por ejemplo, el de SUNAT) no cambia.
- Marcadores con título vacío o inválido fallan con la ruta del elemento.
- Las celdas de tabla se copian al añadirlas: mutar el objeto después no cambia el PDF.
- Perú: el redondeo al céntimo es exacto sobre la representación decimal del monto.
- Utilidades para Perú: `formatearMonto()`, `montoEnLetras()`, `numeroEnLetras()`,
  `validarRUC()`, `validarDNI()`, `textoQRSunat()`, `TipoComprobante` y `TipoDocumentoIdentidad`.
- Perú: los montos muy pequeños (p. ej. `1e-7`) ya no producen `NaN`; se redondean a `0.00`, y el
  redondeo al céntimo es decimal (`1.005` → `1.01`).
- CommonJS: `require("sanpdf")` funciona sin una compilación aparte.
- Nuevo tipo público `PageSizeName` (`"A4" | "A5" | "Letter" | "Legal"`).
- Builders unificados: `at().image()` y `at().qr()` devuelven los mismos `ImageBuilder` y `QRCodeBuilder`
  que usa el flujo (sin alineación); `image()` y `qr()` del flujo devuelven `AlignedImageBuilder` y
  `AlignedQRCodeBuilder`. `divider()` y `at().line()` comparten `LineBuilder`.
- Los mensajes de validación de números no negativos dicen "debe ser cero o mayor" (sin concordancia de género).
- Nuevo archivo `NOTICE` con el aviso de los AFM de Adobe usados para las métricas de las fuentes estándar.
- Build: `pnpm build` limpia `dist/` antes de compilar (nuevo script `clean`), para que no se
  publiquen archivos de estructuras anteriores.
- Nuevos scripts de desarrollo: `pnpm example:carta` y `pnpm preview`.
- Código reorganizado por funcionalidades (`core/`, `shared/`, `features/`, `composition/`) y sin
  código muerto; TypeScript más estricto (`isolatedDeclarations`, `noImplicitOverride`,
  `noImplicitReturns`, `noFallthroughCasesInSwitch`).
- Toda la documentación está en el README; se elimina la carpeta `docs/`.

## 1.0.2

- Indicada la versión mínima de Node.js (18) en `engines` y en el README.
- Eliminado `devEngines`, que impedía usar `npm` dentro del repositorio.
- Añadida al README una sección de desarrollo.

## 1.0.1

- Corregidos los enlaces del README para abrir las guías, los ejemplos y la licencia
  en GitHub, evitando la vista de texto plano al navegar desde npm.io.

## 1.0.0

Versión inicial estable.

- Motor PDF propio sin dependencias de ejecución, con API ESM y tipos TypeScript.
- Composición de texto, filas, columnas y tablas con paginación automática.
- Imágenes JPEG/PNG, códigos QR, enlaces, marcadores y estilos mezclados.
- API por coordenadas, medición de texto y flujo de párrafos entre páginas.
