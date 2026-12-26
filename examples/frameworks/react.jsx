import { useEffect, useState } from "react";
import { crearInforme } from "./informe.js";

export default function Informe({ ventas }) {
  const [url, setUrl] = useState();
  const [error, setError] = useState("");

  const mostrarError = causa => setError(`No se pudo generar el PDF: ${causa.message}`);

  useEffect(() => {
    let nueva;
    setError("");
    try {
      nueva = URL.createObjectURL(crearInforme(ventas).toBlob());
    } catch (causa) {
      mostrarError(causa);
    }
    setUrl(nueva);
    return () => URL.revokeObjectURL(nueva);
  }, [ventas]);

  async function descargar() {
    try {
      await crearInforme(ventas).download("informe-ventas.pdf");
    } catch (causa) {
      mostrarError(causa);
    }
  }

  return (
    <>
      <button type="button" onClick={descargar}>Descargar PDF</button>
      {error && <p role="alert">{error}</p>}
      {url && <iframe src={url} title="Vista previa del informe de ventas" width="100%" height="600" />}
    </>
  );
}
