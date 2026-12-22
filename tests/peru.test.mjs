import assert from "node:assert/strict";
import test from "node:test";
import jsQR from "jsqr";
import {
  PDF, formatearMonto, montoEnLetras, numeroEnLetras, textoQRSunat, validarDNI, validarRUC,
  TipoComprobante, TipoDocumentoIdentidad,
} from "sanpdf";
import { renderPage, withPDF } from "./helpers/reader.mjs";

test("Perú: formatearMonto con separador de miles, redondeo y monedas", () => {
  assert.equal(formatearMonto(1234.5), "S/ 1,234.50");
  assert.equal(formatearMonto(0), "S/ 0.00");
  assert.equal(formatearMonto(1.005), "S/ 1.01");
  assert.equal(formatearMonto(999.999), "S/ 1,000.00");
  assert.equal(formatearMonto(1234567.891), "S/ 1,234,567.89");
  assert.equal(formatearMonto(-8, { moneda: "USD" }), "US$ -8.00");
  assert.equal(formatearMonto(-0.001), "S/ 0.00");
  assert.equal(formatearMonto(2500, { simbolo: false }), "2,500.00");
  assert.throws(() => formatearMonto(Number.NaN), /finito/);
  assert.throws(() => formatearMonto(1e13), /supera/);
  assert.throws(() => formatearMonto(1, { moneda: "EUR" }), /Moneda no admitida/);
});

test("Perú: numeroEnLetras cubre unidades, apócopes, centenas y millones", () => {
  const casos = {
    0: "CERO", 1: "UNO", 15: "QUINCE", 16: "DIECISÉIS", 21: "VEINTIUNO", 22: "VEINTIDÓS", 30: "TREINTA",
    31: "TREINTA Y UNO", 99: "NOVENTA Y NUEVE", 100: "CIEN", 101: "CIENTO UNO", 115: "CIENTO QUINCE",
    500: "QUINIENTOS", 777: "SETECIENTOS SETENTA Y SIETE", 1000: "MIL", 1001: "MIL UNO",
    2000: "DOS MIL", 21000: "VEINTIÚN MIL", 31000: "TREINTA Y UN MIL", 100000: "CIEN MIL",
    101000: "CIENTO UN MIL", 999999: "NOVECIENTOS NOVENTA Y NUEVE MIL NOVECIENTOS NOVENTA Y NUEVE",
    1000000: "UN MILLÓN", 1000001: "UN MILLÓN UNO", 2500000: "DOS MILLONES QUINIENTOS MIL",
    21000000: "VEINTIÚN MILLONES", 1000000000: "MIL MILLONES", 1001000000: "MIL UN MILLONES",
  };
  for (const [valor, letras] of Object.entries(casos)) assert.equal(numeroEnLetras(Number(valor)), letras, valor);
  assert.throws(() => numeroEnLetras(1.5), /enteros/);
  assert.throws(() => numeroEnLetras(-1), /enteros/);
});

test("Perú: montoEnLetras para la leyenda del comprobante", () => {
  assert.equal(montoEnLetras(1250.5), "MIL DOSCIENTOS CINCUENTA CON 50/100 SOLES");
  assert.equal(montoEnLetras(118), "CIENTO DIECIOCHO CON 00/100 SOLES");
  assert.equal(montoEnLetras(1), "UNO CON 00/100 SOLES");
  assert.equal(montoEnLetras(0.99), "CERO CON 99/100 SOLES");
  assert.equal(montoEnLetras(21.01, { moneda: "USD", conector: "Y" }), "VEINTIUNO Y 01/100 DÓLARES AMERICANOS");
  assert.throws(() => montoEnLetras(-5), /negativos/);
});

test("Perú: validación de RUC y DNI", () => {
  assert.equal(validarRUC("20131312955"), true);
  assert.equal(validarRUC("20100070970"), true);
  assert.equal(validarRUC("20131312954"), false, "dígito verificador");
  assert.equal(validarRUC("30131312955"), false, "prefijo");
  assert.equal(validarRUC("2013131295"), false, "longitud");
  assert.equal(validarDNI("12345678"), true);
  assert.equal(validarDNI("1234567"), false);
  assert.equal(validarDNI("1234567A"), false);
});

test("Perú: texto del QR SUNAT con validaciones", () => {
  const datos = {
    rucEmisor: "20131312955", tipoComprobante: TipoComprobante.FACTURA, serie: "F001", numero: 123,
    igv: 18, total: 118, fechaEmision: "2026-10-31",
    tipoDocumentoAdquirente: TipoDocumentoIdentidad.RUC, numeroDocumentoAdquirente: "20100070970",
  };
  assert.equal(textoQRSunat(datos), "20131312955|01|F001|123|18.00|118.00|2026-10-31|6|20100070970|");
  assert.equal(textoQRSunat({ ...datos, fechaEmision: new Date(2026, 0, 5), hash: "abc=" }),
    "20131312955|01|F001|123|18.00|118.00|2026-01-05|6|20100070970|abc=|");
  assert.throws(() => textoQRSunat({ ...datos, rucEmisor: "20131312954" }), /RUC del emisor/);
  assert.throws(() => textoQRSunat({ ...datos, serie: "F1" }), /Serie/);
  assert.throws(() => textoQRSunat({ ...datos, numero: "123456789" }), /Número de comprobante/);
  assert.throws(() => textoQRSunat({ ...datos, fechaEmision: "2026-02-30" }), /Fecha/);
  assert.throws(() => textoQRSunat({ ...datos, total: -1 }), /total/);
});

test("Perú: boleta con QR SUNAT legible y monto en letras en el PDF", async () => {
  const qr = textoQRSunat({
    rucEmisor: "20131312955", tipoComprobante: TipoComprobante.BOLETA, serie: "B001", numero: "45",
    igv: 3.6, total: 23.6, fechaEmision: "2026-10-31",
    tipoDocumentoAdquirente: TipoDocumentoIdentidad.DNI, numeroDocumentoAdquirente: "12345678",
  });
  const document = new PDF({ size: [300, 360], margin: 20 });
  document.text(`Total: ${formatearMonto(23.6)}`).alignRight();
  document.text(`SON: ${montoEnLetras(23.6)}`).fontSize(9);
  document.qr(qr).size(140).alignCenter();
  const bytes = document.toBytes();
  const image = await renderPage(bytes, 1, 3);
  assert.equal(jsQR(image.data, image.width, image.height)?.data, qr);
  const text = await withPDF(bytes, async reader => (await (await reader.getPage(1)).getTextContent()).items.map(item => item.str).join(" "));
  assert.match(text, /S\/ 23\.60/);
  assert.match(text, /VEINTITRÉS CON 60\/100 SOLES/);
});

test("Perú: montos muy pequeños (notación exponencial) se redondean a cero", () => {
  assert.equal(formatearMonto(1e-7), "S/ 0.00");
  assert.equal(formatearMonto(-1e-7), "S/ 0.00");
  assert.equal(montoEnLetras(1e-7), "CERO CON 00/100 SOLES");
  assert.equal(formatearMonto(1.005), "S/ 1.01");
  assert.equal(formatearMonto(999.999), "S/ 1,000.00");
  const datos = {
    rucEmisor: "20131312955", tipoComprobante: TipoComprobante.FACTURA, serie: "F001", numero: 1,
    igv: 1e-7, total: 1.005, fechaEmision: "2026-10-31",
    tipoDocumentoAdquirente: TipoDocumentoIdentidad.RUC, numeroDocumentoAdquirente: "20100070970",
  };
  assert.equal(textoQRSunat(datos), "20131312955|01|F001|1|0.00|1.01|2026-10-31|6|20100070970|");
  assert.throws(() => textoQRSunat({ ...datos, igv: NaN }), /IGV/);
});
