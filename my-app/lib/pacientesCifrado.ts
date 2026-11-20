import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";

// Cifrado de los datos personales del paciente (AES-256-GCM). Solo para código de servidor.
// La clave vive en la variable de entorno DATOS_CLAVE (32 bytes en base64), separada de la base de datos:
// quien vea la tabla de Supabase o se lleve un respaldo solo encuentra texto ilegible.
// Cada valor se liga a SU paciente y SU columna (dato autenticado adicional): no se puede copiar el valor cifrado de una fila a otra.
// Los valores que aún no están cifrados (pacientes anteriores a esta función) se leen tal cual, para poder migrarlos sin cortar el servicio.

const PREFIJO = "enc1:";
// Estas columnas de "clientes" se guardan cifradas. genero, estado_civil y estatus quedan en claro para las estadísticas.
export const CAMPOS_CIFRADOS = ["nombre", "apellido", "telefono", "correo", "colonia", "municipio", "codigo_postal", "fecha_nacimiento", "motivo_consulta", "historia"] as const;
export type CampoCifrado = (typeof CAMPOS_CIFRADOS)[number];

function clave(): Buffer {
  const b64 = process.env.DATOS_CLAVE;
  if (!b64) throw new Error("Falta la variable DATOS_CLAVE");
  const k = Buffer.from(b64, "base64");
  if (k.length !== 32) throw new Error("DATOS_CLAVE debe tener 32 bytes en base64");
  return k;
}

export const estaCifrado = (v: unknown): v is string => typeof v === "string" && v.startsWith(PREFIJO);

// Cifra un valor (texto, o el objeto de la historia clínica). Devuelve "enc1:" + base64(IV 12 bytes + etiqueta 16 bytes + texto cifrado).
export function cifrarValor(valor: unknown, clienteId: string, campo: string): string {
  const texto = typeof valor === "string" ? valor : JSON.stringify(valor ?? null);
  const iv = randomBytes(12);
  const cifrador = createCipheriv("aes-256-gcm", clave(), iv);
  cifrador.setAAD(Buffer.from(`${clienteId}:${campo}`, "utf8"));
  const datos = Buffer.concat([cifrador.update(texto, "utf8"), cifrador.final()]);
  return PREFIJO + Buffer.concat([iv, cifrador.getAuthTag(), datos]).toString("base64");
}

// Descifra un valor. Si no está cifrado, lo devuelve igual. La historia vuelve como objeto.
export function descifrarValor(valor: unknown, clienteId: string, campo: string): unknown {
  if (!estaCifrado(valor)) return valor;
  const bytes = Buffer.from(valor.slice(PREFIJO.length), "base64");
  const descifrador = createDecipheriv("aes-256-gcm", clave(), bytes.subarray(0, 12));
  descifrador.setAAD(Buffer.from(`${clienteId}:${campo}`, "utf8"));
  descifrador.setAuthTag(bytes.subarray(12, 28));
  const texto = Buffer.concat([descifrador.update(bytes.subarray(28)), descifrador.final()]).toString("utf8");
  return campo === "historia" ? JSON.parse(texto) : texto;
}

// Descifra todas las columnas cifradas que traiga la fila (necesita "id").
export function descifrarFila<T extends { id: string }>(fila: T): T {
  const salida: Record<string, unknown> = { ...fila };
  for (const c of CAMPOS_CIFRADOS) if (c in salida) salida[c] = descifrarValor(salida[c], fila.id, c);
  return salida as T;
}

// Cifra solo las columnas cifradas que vengan en "campos"; las demás pasan sin cambio.
export function cifrarCampos(clienteId: string, campos: Record<string, unknown>): Record<string, unknown> {
  const salida: Record<string, unknown> = { ...campos };
  for (const c of CAMPOS_CIFRADOS) if (c in salida && salida[c] !== undefined && !estaCifrado(salida[c])) salida[c] = cifrarValor(salida[c], clienteId, c);
  return salida;
}

// Huella del correo (HMAC con la misma clave) para detectar correos repetidos sin guardarlo en claro.
export function huellaCorreo(correo: string): string {
  return createHmac("sha256", clave()).update(`correo:${correo.trim().toLowerCase()}`).digest("hex");
}

// Edad cumplida a partir de la fecha de nacimiento (AAAA-MM-DD). null si la fecha no es válida.
export function edadDe(fecha: unknown, hoy = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fecha ?? ""));
  if (!m) return null;
  let edad = hoy.getFullYear() - Number(m[1]);
  if (hoy.getMonth() + 1 < Number(m[2]) || (hoy.getMonth() + 1 === Number(m[2]) && hoy.getDate() < Number(m[3]))) edad--;
  return edad >= 0 && edad < 150 ? edad : null;
}
