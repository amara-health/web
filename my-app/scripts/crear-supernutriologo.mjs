// Crea (o actualiza) la cuenta única de supernutriólogo.
// Antes corre la migración 017_supernutriologo.sql en Supabase.
// Uso (desde la raíz del proyecto):
//   node --env-file=.env.local scripts/crear-supernutriologo.mjs paola.ortiz@amara.com "Amara.123" [Nombre] [Apellido]
// Si la cuenta ya existe, solo se le actualiza la contraseña y el rol.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
const correo = (process.argv[2] ?? "").trim().toLowerCase();
const contrasena = process.argv[3] ?? "";
const nombre = process.argv[4] ?? "Paola";
const apellido = process.argv[5] ?? "Ortiz";
if (!url || !llave) { console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY (¿corriste con --env-file=.env.local?)."); process.exit(1); }
if (!correo.includes("@") || contrasena.length < 6) { console.error('Uso: node --env-file=.env.local scripts/crear-supernutriologo.mjs correo "contraseña" [Nombre] [Apellido]'); process.exit(1); }

const admin = createClient(url, llave, { auth: { persistSession: false, autoRefreshToken: false } });

// Solo puede existir una cuenta con este rol.
const { data: otros } = await admin.from("perfiles").select("id, correo").eq("rol", "supernutriologo");
if (otros?.some((p) => p.correo !== correo)) { console.error(`Ya existe otro supernutriólogo (${otros.find((p) => p.correo !== correo).correo}). Solo se permite una cuenta con este rol.`); process.exit(1); }

let id;
const { data: creado, error } = await admin.auth.admin.createUser({ email: correo, password: contrasena, email_confirm: true, user_metadata: { rol: "nutriologo", nombre, apellido } });
if (error) {
  if (!/registered|already|exists/i.test(error.message)) { console.error("No se pudo crear la cuenta:", error.message); process.exit(1); }
  const { data: p } = await admin.from("perfiles").select("id").eq("correo", correo).maybeSingle();
  if (!p) { console.error("El correo ya existe en Auth pero no tiene perfil; revísalo en Supabase."); process.exit(1); }
  id = p.id;
  const { error: e2 } = await admin.auth.admin.updateUserById(id, { password: contrasena, email_confirm: true });
  if (e2) { console.error("No se pudo actualizar la contraseña:", e2.message); process.exit(1); }
} else id = creado.user.id;

// El trigger crea el perfil como nutriólogo; aquí se sube a supernutriologo (solo la llave de servicio puede cambiar el rol).
const { error: e3 } = await admin.from("perfiles").update({ rol: "supernutriologo", nombre, apellido, correo }).eq("id", id);
if (e3) { console.error("No se pudo asignar el rol (¿corriste la migración 017?):", e3.message); process.exit(1); }
console.log(`Listo: ${correo} ahora es supernutriologo. Entra desde el acceso de nutriólogos.`);
