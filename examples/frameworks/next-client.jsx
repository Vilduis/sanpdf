"use client";

import { useState } from "react";
import { crearInforme } from "./informe.js";

export default function BotonInforme({ ventas }) {
  const [error, setError] = useState("");

  async function descargar() {
    setError("");
    try {
      await crearInforme(ventas).download("informe-ventas.pdf");
    } catch (causa) {
      setError(`No se pudo generar el PDF: ${causa.message}`);
    }
  }

  return (
    <>
      <button type="button" onClick={descargar}>Descargar PDF</button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
