// API pública de SanPDF. Cada feature expone su parte desde su propio index.ts.

// Composición (API principal)
export { PDF } from "./composition/pdf.js";
export type { PDFOptions } from "./composition/pdf.js";
export { LayoutError } from "./composition/engine/types.js";
export type { ColumnWidth } from "./composition/engine/columns.js";
export type { FlowBuilder, SectionBuilder } from "./composition/builders/flow.builder.js";

// Features
export * from "./features/text/index.js";
export * from "./features/image/index.js";
export * from "./features/qr-code/index.js";
export * from "./features/table/index.js";
export * from "./features/divider/index.js";
export * from "./features/list/index.js";
export * from "./features/position/index.js";
export * from "./features/peru/index.js";

// Utilidades compartidas
export { rgb, hex } from "./shared/color.js";
export type { RGBColor, Color } from "./shared/color.js";
export { mm, cm, inch } from "./shared/units.js";
export type { Spacing } from "./shared/spacing.js";
export type { PageSize, PageSizeName } from "./core/page-sizes.js";
