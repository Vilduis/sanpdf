# SanPDF — guía para agentes

Librería para generar PDF desde JavaScript/TypeScript, **sin dependencias de runtime**, con una API
simple pensada para cualquier tipo de documento (informes, cartas, contratos, tickets, comprobantes…).
Incluye utilidades para Perú (montos en soles, monto en letras, RUC/DNI, QR de SUNAT) como un módulo más.

## Tecnologías (usar solo estas)

- **Lenguaje:** TypeScript 7 (`typescript ^7`, compilador nativo `tsc`). Nada de Babel, SWC, esbuild,
  Vite, tsup ni otros bundlers.
- **Runtime:** Node.js `^20.19.0 || >=22.12.0` y navegadores modernos. El código de `src/` no puede usar
  `node:*`, `Buffer`, `process` ni `fs` (excepción única: `PDF.save()`, que importa `node:fs/promises`
  de forma dinámica y falla con un error claro en el navegador).
- **Módulos:** solo ESM (`"type": "module"`, NodeNext). `require("sanpdf")` funciona por require(esm).
- **Gestor de paquetes:** pnpm (versión en `packageManager`). No usar npm ni yarn; no crear `package-lock.json`.
- **Tests:** `node:test` + `node:assert` en `tests/*.test.mjs`, contra `dist/` (los tests importan
  `"sanpdf"`; las piezas internas solo vía `tests/helpers/internal.mjs`). Nada de Jest, Vitest ni Mocha.
- **Dependencias de desarrollo permitidas:** `typescript`, `pdfjs-dist` (leer/renderizar PDF en tests y
  preview), `@napi-rs/canvas` (canvas para pdfjs), `jsqr` (decodificar QR en tests).
  **Prohibido añadir dependencias de runtime.** Cualquier dev dependency nueva requiere aprobación del usuario.
- **Todo el motor es propio:** escritor PDF, zlib (deflate/inflate), JPEG/PNG, codificador QR, métricas de
  fuentes estándar y WinAnsi. No reemplazar por librerías externas.

## Comandos

```
pnpm build    # limpia dist/ y compila con tsc
pnpm check    # comprobación de tipos sin emitir
pnpm test     # build + node --test tests/*.test.mjs
pnpm example  # genera output/ejemplo-api.pdf con examples/api.mjs
pnpm example:carta  # genera output/carta.pdf con examples/carta.mjs
pnpm preview <archivo.pdf>  # renderiza un PDF a PNG con PDF.js (utilidad de desarrollo)
```

Antes de dar una tarea por terminada: `pnpm check` y `pnpm test` en verde.

## Arquitectura

```
src/
├─ index.ts        API pública (solo lo que el usuario necesita)
├─ shared/         utilidades sin dependencias internas (color, unidades, números, zlib, codificación)
├─ core/           motor PDF de bajo nivel (documento, página, objetos, writer) — INTERNO
├─ composition/    clase PDF, modelo, builders y engine (measure → paginate → render)
└─ features/<n>/   una carpeta por funcionalidad (ver regla abajo)
```

Cada feature va en su carpeta. Los nodos que fluyen usan `<n>.model.ts`, `<n>.builder.ts` y
`<n>.measure.ts` cuando tiene sentido; las features pequeñas pueden ir en un solo archivo y `peru` es un
módulo de utilidades.

Flujo: API `PDF` → modelo (`PageDefinition`/`Node`) → `measure` → `paginate` (PageFlow) → `render`
(PDFDocument/PDFPage internos) → bytes.

## API pública (v2)

Un solo punto de entrada: `new PDF(opciones)`. Tres niveles sobre el mismo objeto:

1. **Flujo:** `heading`, `text`, `list`, `table(...).row(...)`, `image`, `qr`, `divider`, `space`, `pageBreak`.
2. **Diseño:** `header()`, `footer()`, `columns(...anchos)` (devuelve las columnas, sin callbacks).
3. **Posición exacta:** `at(x, y)` en la página actual, sin ocupar espacio en el flujo.

Salida: `toBytes()`, `save(ruta)` (solo Node), `pageCount`.

Principios: una sola forma de hacer cada cosa; argumentos variádicos en vez de arreglos; objetos solo
para casos especiales; valores por defecto razonables; mensajes de error claros en español.
`PDFDocument`, `PDFPage` y demás piezas de `core/` **no** se exportan.

## Convenciones de código

- TypeScript estricto: sin `any`, sin `@ts-ignore`, `switch` exhaustivos con `assertNever`.
- Respetar `isolatedDeclarations`, `verbatimModuleSyntax` (`import type` para tipos),
  `exactOptionalPropertyTypes` y `noUncheckedIndexedAccess`.
- Archivos en kebab-case; imports relativos con extensión `.js`.
- Unidades en puntos (`mm()`, `cm()`, `inch()` para convertir); origen en la esquina superior izquierda.
- Textos, errores, README y CHANGELOG en español.
- No dejar código muerto, exports sin uso ni archivos huérfanos.
- **Sin comentarios en el código** (`//`, `/* */`). Si algo necesita explicación, mejor un nombre claro
  de función, variable o constante.
- **Única excepción: JSDoc en la API pública** (lo exportado desde `src/index.ts`: clase `PDF`, builders,
  opciones, utilidades). Es el manual que el usuario ve en el editor, así que escríbelo como la
  documentación de React: una o dos frases claras en español, qué hace y cuándo usarlo, y un `@example`
  corto solo si aporta. Sin detalles internos, sin repetir los tipos y sin párrafos largos.

## Git

No hacer commits, push ni publicar en npm: el usuario hace sus propios commits. Al terminar, indicar
qué archivos cambiaron y sugerir los comandos.
