// Cifra los datos personales de los pacientes que ya existen (los nuevos ya se guardan cifrados).
// Se puede correr varias veces: lo que ya está cifrado se salta. Antes: corre la migración 027 y pon DATOS_CLAVE en .env.local.
// Uso (desde la raíz del proyecto):
//   node --env-file=.env.local scripts/cifrar-pacientes.mjs            (cifra)
//   node --env-file=.env.local scripts/cifrar-pacientes.mjs --simular  (solo cuenta, no cambia nada)
import { createClient } from "@supabase/supabase-js";
import { CAMPOS_CIFRADOS, cifrarCampos, estaCifrado, huellaCorreo } from "./cifrado-datos.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
const simular = process.argv.includes("--simular");
if (!url || !llave) { console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY."); process.exit(1); }
huellaCorreo("prueba@ejemplo.com"); // valida DATOS_CLAVE antes de tocar nada

const admin = createClient(url, llave, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: filas, error } = await admin.from("clientes").select(["id", "user_id", "correo_hash", ...CAMPOS_CIFRADOS].join(", "));
if (error) {
  console.error("No se pudo leer clientes:", error.message, error.message.includes("correo_hash") ? "\n¿Corriste la migración 027?" : "");
  process.exit(1);
}

let cifrados = 0, yaListos = 0, fallidos = 0, usuarios = 0;
for (const f of filas) {
  const pendientes = CAMPOS_CIFRADOS.filter((c) => !estaCifrado(f[c]));
  const cambios = {};
  if (pendientes.length) {
    const nuevos = cifrarCampos(f.id, Object.fromEntries(pendientes.map((c) => [c, f[c]])));
    Object.assign(cambios, nuevos);
  }
  if (!f.correo_hash) {
    if (pendientes.includes("correo")) cambios.correo_hash = huellaCorreo(String(f.correo));
    else console.warn(`  ${f.id}: el correo ya está cifrado pero falta su huella; revísalo a mano.`);
  }
  if (!Object.keys(cambios).length) { yaListos++; }
  else if (simular) { cifrados++; }
  else {
    const { error: e } = await admin.from("clientes").update(cambios).eq("id", f.id);
    if (e) { console.error(`  ${f.id}: no se pudo actualizar (${e.message})`); fallidos++; continue; }
    cifrados++;
  }
  // El nombre también pudo quedar en el perfil y en los metadatos de la cuenta de acceso: se borra (el paciente lo lee de su ficha).
  if (f.user_id && !simular) {
    await admin.from("perfiles").update({ nombre: null, apellido: null }).eq("id", f.user_id).eq("rol", "cliente");
    const { data: u } = await admin.auth.admin.getUserById(f.user_id);
    const meta = u?.user?.user_metadata ?? {};
    if (u?.user && ("nombre" in meta || "apellido" in meta)) {
      const { nombre, apellido, ...resto } = meta;
      const { error: em } = await admin.auth.admin.updateUserById(f.user_id, { user_metadata: resto });
      if (!em) usuarios++;
    }
  }
}
console.log(`\n${simular ? "(Simulación) " : ""}Pacientes: ${filas.length} · ${simular ? "por cifrar" : "cifrados"}: ${cifrados} · ya estaban listos: ${yaListos}${fallidos ? ` · con error: ${fallidos}` : ""}`);
if (!simular) console.log(`Cuentas de acceso sin nombre en sus metadatos: ${usuarios}`);
