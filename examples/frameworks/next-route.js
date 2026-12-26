import { crearInforme } from "./informe.js";

const ventas = [
  { producto: "Teclado", total: 350 },
  { producto: "Monitor", total: 1280.5 },
];

export function GET() {
  try {
    return new Response(crearInforme(ventas).toBytes(), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="informe-ventas.pdf"',
      },
    });
  } catch (causa) {
    console.error(causa);
    return new Response("No se pudo generar el informe.", { status: 500 });
  }
}
