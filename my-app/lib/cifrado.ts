import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

// Cifrado AES-256-GCM para las contraseñas temporales. Solo para código de servidor.
// La clave vive en la variable de entorno CONTRASENAS_CLAVE (32 bytes en base64), separada de la base de datos.
const ALGORITMO = "aes-256-gcm";

function clave(): Buffer {
  const b64 = process.env.CONTRASENAS_CLAVE;
  if (!b64) throw new Error("Falta la variable CONTRASENAS_CLAVE");
  const k = Buffer.from(b64, "base64");
  if (k.length !== 32) throw new Error("CONTRASENAS_CLAVE debe tener 32 bytes en base64");
  return k;
}

// Devuelve base64 de: IV (12 bytes) + etiqueta de autenticación (16 bytes) + texto cifrado.
export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const cifrador = createCipheriv(ALGORITMO, clave(), iv);
  const datos = Buffer.concat([cifrador.update(texto, "utf8"), cifrador.final()]);
  return Buffer.concat([iv, cifrador.getAuthTag(), datos]).toString("base64");
}

export function descifrar(payload: string): string {
  const bytes = Buffer.from(payload, "base64");
  const descifrador = createDecipheriv(ALGORITMO, clave(), bytes.subarray(0, 12));
  descifrador.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([descifrador.update(bytes.subarray(28)), descifrador.final()]).toString("utf8");
}
