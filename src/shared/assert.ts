export function assertNever(value: never, message = "Caso no contemplado"): never {
  throw new Error(`${message}: ${JSON.stringify(value)}`);
}
