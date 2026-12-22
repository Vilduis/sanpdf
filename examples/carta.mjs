import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PDF, rgb } from "sanpdf";

// Datos ficticios. Edita este objeto para personalizar la carta.
const datos = {
  remitente: {
    organizacion: "Centro Educativo Los Álamos",
    direccion: "Av. Los Álamos 123, Lima",
    contacto: "contacto@example.com | Tel. 01 555 0100",
    nombre: "María López Torres",
    cargo: "Directora",
  },
  lugar: "Lima",
  fecha: "26 de septiembre de 2026",
  numero: "015-2026",
  destinatario: {
    nombre: "Señor Carlos Mendoza Ruiz",
    cargo: "Gerente de Relaciones Institucionales",
    organizacion: "Empresa Ejemplo S.A.C.",
  },
  asunto: "Solicitud de reunión para una colaboración educativa",
  saludo: "De mi consideración:",
  parrafos: [
    "Me dirijo a usted en representación del Centro Educativo Los Álamos para "
      + "solicitar una reunión en la que podamos evaluar una colaboración orientada "
      + "a fortalecer las oportunidades de aprendizaje de nuestros estudiantes.",
    "Nos gustaría presentar una propuesta de talleres de orientación vocacional "
      + "y actividades de acercamiento al entorno profesional. Consideramos que "
      + "la experiencia de su equipo puede aportar herramientas valiosas para "
      + "que los estudiantes conozcan distintas áreas de trabajo y desarrollen sus habilidades.",
    "Agradeceremos que nos indique una fecha y un horario disponibles durante las "
      + "próximas semanas. La reunión puede realizarse de manera presencial o virtual, "
      + "según su preferencia. Puede comunicarse con nosotros mediante los datos "
      + "incluidos en esta carta para coordinar los detalles.",
    "Agradezco de antemano su atención y quedo a la espera de su respuesta.",
  ],
  despedida: "Atentamente,",
};

export function createLetter(carta = datos) {
  const gris = rgb(0.35, 0.35, 0.35);
  const doc = new PDF({
    title: `Carta ${carta.numero} - ${carta.asunto}`,
    author: carta.remitente.nombre,
    subject: carta.asunto,
    size: "A4",
    margin: 56,
    fontSize: 11,
  });
  // El interlineado de 16 pt es el de todo el cuerpo de la carta.
  const texto = (flujo, contenido) => flujo.text(contenido).lineHeight(16);

  const encabezado = doc.header();
  encabezado.gap(5);
  encabezado.text(carta.remitente.organizacion).fontSize(17).lineHeight(22).bold();
  // El padding inferior separa el encabezado del contenido (24 pt en total).
  encabezado.text(carta.remitente.direccion).fontSize(9).color(gris).padding({ bottom: 12 });

  doc.gap(16);
  texto(doc, `${carta.lugar}, ${carta.fecha}`).alignRight();
  texto(doc, `CARTA N.º ${carta.numero}`).bold();

  // Una sola columna mantiene juntos los datos del destinatario al cambiar de página.
  const [destinatario] = doc.columns("*");
  destinatario.gap(3);
  texto(destinatario, carta.destinatario.nombre).bold();
  texto(destinatario, `${carta.destinatario.cargo}\n${carta.destinatario.organizacion}\nPresente.`);

  texto(doc, `Asunto: ${carta.asunto}`).bold().keepTogether();
  texto(doc, carta.saludo);
  for (const parrafo of carta.parrafos) texto(doc, parrafo);

  // Despedida y firma permanecen juntas; padding deja espacio para firmar a mano.
  const [firma] = doc.columns("*");
  firma.gap(4);
  texto(firma, carta.despedida);
  texto(firma, carta.remitente.nombre).bold().padding({ top: 28 });
  texto(firma, carta.remitente.cargo);

  // El padding superior separa el pie del contenido (24 pt en total).
  const [contacto, pagina] = doc.footer().columns("*", 110);
  contacto.text(carta.remitente.contacto).fontSize(8).color(gris).padding({ top: 12 });
  pagina.pageNumber().fontSize(8).alignRight().color(gris).padding({ top: 12 });
  return doc;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const doc = createLetter();
  await mkdir(new URL("../output/", import.meta.url), { recursive: true });
  await doc.save(fileURLToPath(new URL("../output/carta.pdf", import.meta.url)));
  console.log(`Generado output/carta.pdf (${doc.pageCount} páginas).`);
}
