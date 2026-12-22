/** Pesos del dígito verificador del RUC (módulo 11). */
const PESOS_RUC = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;
/** Prefijos válidos: 10 persona natural, 15/16/17 otros contribuyentes, 20 persona jurídica. */
const PREFIJOS_RUC: ReadonlySet<string> = new Set(["10", "15", "16", "17", "20"]);

/** Comprueba el formato, el prefijo y el dígito verificador de un RUC de 11 dígitos. */
export function validarRUC(ruc: string): boolean {
  if (typeof ruc !== "string" || !/^\d{11}$/.test(ruc) || !PREFIJOS_RUC.has(ruc.slice(0, 2))) return false;
  const digitos = [...ruc].map(Number);
  const suma = PESOS_RUC.reduce((total, peso, index) => total + peso * (digitos[index] ?? 0), 0);
  const resto = 11 - (suma % 11);
  const verificador = resto === 10 ? 0 : resto === 11 ? 1 : resto;
  return verificador === digitos[10];
}

/** Comprueba que el DNI tenga exactamente 8 dígitos. */
export function validarDNI(dni: string): boolean {
  return typeof dni === "string" && /^\d{8}$/.test(dni);
}
