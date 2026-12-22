import { validarRUC } from "./documentos.js";
import { MONTO_MAXIMO, aCentimos } from "./redondeo.js";

/** Catálogo 01 de SUNAT: tipos de comprobante más usados. */
export const TipoComprobante: {
  readonly FACTURA: "01";
  readonly BOLETA: "03";
  readonly NOTA_CREDITO: "07";
  readonly NOTA_DEBITO: "08";
} = Object.freeze({ FACTURA: "01", BOLETA: "03", NOTA_CREDITO: "07", NOTA_DEBITO: "08" });

/** Catálogo 06 de SUNAT: tipos de documento de identidad. */
export const TipoDocumentoIdentidad: {
  readonly SIN_DOCUMENTO: "0";
  readonly DNI: "1";
  readonly CARNET_EXTRANJERIA: "4";
  readonly RUC: "6";
  readonly PASAPORTE: "7";
} = Object.freeze({ SIN_DOCUMENTO: "0", DNI: "1", CARNET_EXTRANJERIA: "4", RUC: "6", PASAPORTE: "7" });

export interface DatosQRSunat {
  readonly rucEmisor: string;
  /** Catálogo 01, por ejemplo TipoComprobante.FACTURA ("01"). */
  readonly tipoComprobante: (typeof TipoComprobante)[keyof typeof TipoComprobante];
  /** Cuatro caracteres, por ejemplo "F001" o "B001". */
  readonly serie: string;
  /** Correlativo de hasta 8 dígitos. */
  readonly numero: string | number;
  readonly igv: number;
  readonly total: number;
  /** "AAAA-MM-DD" o una fecha (se usan sus componentes locales). */
  readonly fechaEmision: string | Date;
  /** Catálogo 06, por ejemplo TipoDocumentoIdentidad.RUC ("6"). */
  readonly tipoDocumentoAdquirente: (typeof TipoDocumentoIdentidad)[keyof typeof TipoDocumentoIdentidad];
  readonly numeroDocumentoAdquirente: string;
  /** Valor resumen (DigestValue) del XML firmado, si se desea incluir. */
  readonly hash?: string;
}

function importe(valor: number, campo: string): string {
  if (!Number.isFinite(valor) || valor < 0 || valor > MONTO_MAXIMO) {
    throw new RangeError(`${campo} debe ser un número entre 0 y 999 999 999 999.99.`);
  }
  return (aCentimos(valor) / 100).toFixed(2);
}

const ANIO_MINIMO = 1000;
const ANIO_MAXIMO = 9999;

function fecha(valor: string | Date): string {
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime()) || valor.getFullYear() < ANIO_MINIMO || valor.getFullYear() > ANIO_MAXIMO) throw new RangeError("La fecha de emisión no es válida.");
    const dos = (numero: number): string => String(numero).padStart(2, "0");
    return `${valor.getFullYear()}-${dos(valor.getMonth() + 1)}-${dos(valor.getDate())}`;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  const [, anio, mes, dia] = match ?? [];
  const date = new Date(Number(anio), Number(mes) - 1, Number(dia));
  if (!match || Number(anio) < ANIO_MINIMO || date.getMonth() !== Number(mes) - 1 || date.getDate() !== Number(dia)) {
    throw new RangeError(`Fecha de emisión inválida: "${valor}". Usa el formato AAAA-MM-DD.`);
  }
  return valor;
}

/**
 * Contenido del código QR de la representación impresa de un comprobante electrónico:
 * RUC|TIPO|SERIE|NÚMERO|IGV|TOTAL|FECHA|TIPO DOC. ADQUIRENTE|NÚM. DOC. ADQUIRENTE|[HASH|]
 * Úsalo con doc.qr(textoQRSunat({ ... })).
 */
export function textoQRSunat(datos: DatosQRSunat): string {
  if (!validarRUC(datos.rucEmisor)) throw new Error(`RUC del emisor inválido: "${datos.rucEmisor}".`);
  if (!Object.values<string>(TipoComprobante).includes(datos.tipoComprobante)) {
    throw new Error("El tipo de comprobante debe ser un código del catálogo 01: usa TipoComprobante.");
  }
  if (!/^[A-Z0-9]{4}$/.test(datos.serie)) throw new Error(`Serie inválida: "${datos.serie}". Usa 4 caracteres, por ejemplo "F001".`);
  const numero = String(datos.numero);
  if (!/^\d{1,8}$/.test(numero)) throw new Error(`Número de comprobante inválido: "${numero}". Usa hasta 8 dígitos.`);
  if (!Object.values<string>(TipoDocumentoIdentidad).includes(datos.tipoDocumentoAdquirente)) {
    throw new Error("El tipo de documento del adquirente debe ser un código del catálogo 06: usa TipoDocumentoIdentidad.");
  }
  if (!/^[0-9A-Za-z-]{1,15}$/.test(datos.numeroDocumentoAdquirente)) throw new Error("Número de documento del adquirente inválido.");
  const campos = [
    datos.rucEmisor, datos.tipoComprobante, datos.serie, numero,
    importe(datos.igv, "El IGV"), importe(datos.total, "El total"), fecha(datos.fechaEmision),
    datos.tipoDocumentoAdquirente, datos.numeroDocumentoAdquirente,
  ];
  if (datos.hash !== undefined) {
    if (!datos.hash || datos.hash.includes("|")) throw new Error("El valor resumen no puede estar vacío ni contener «|».");
    campos.push(datos.hash);
  }
  return `${campos.join("|")}|`;
}
