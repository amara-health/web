// Mismo algoritmo que lib/pacientesCifrado.ts (AES-256-GCM, AAD = "<id>:<campo>", prefijo "enc1:"), para los scripts de línea de comandos.
import { createCipheriv, createHmac, randomBytes } from "node:crypto";

const PREFIJO = "enc1:";
export const CAMPOS_CIFRADOS = ["nombre", "apellido", "telefono", "correo", "colonia", "municipio", "codigo_postal", "fecha_nacimiento", "motivo_consulta", "historia"];

export function clave() {
  const b64 = process.env.DATOS_CLAVE;
  if (!b64) { console.error("Falta DATOS_CLAVE en .env.local (genera una con: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\")."); process.exit(1); }
  const k = Buffer.from(b64, "base64");
  if (k.length !== 32) { console.error("DATOS_CLAVE debe tener 32 bytes en base64."); process.exit(1); }
  return k;
}
export const estaCifrado = (v) => typeof v === "string" && v.startsWith(PREFIJO);

export function cifrarValor(valor, clienteId, campo) {
  const texto = typeof valor === "string" ? valor : JSON.stringify(valor ?? null);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", clave(), iv);
  c.setAAD(Buffer.from(`${clienteId}:${campo}`, "utf8"));
  const datos = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return PREFIJO + Buffer.concat([iv, c.getAuthTag(), datos]).toString("base64");
}

export function cifrarCampos(clienteId, campos) {
  const salida = { ...campos };
  for (const c of CAMPOS_CIFRADOS) if (c in salida && salida[c] !== undefined && !estaCifrado(salida[c])) salida[c] = cifrarValor(salida[c], clienteId, c);
  return salida;
}

export const huellaCorreo = (correo) => createHmac("sha256", clave()).update(`correo:${correo.trim().toLowerCase()}`).digest("hex");
