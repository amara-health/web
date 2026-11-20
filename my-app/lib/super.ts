import { createClient } from "@/lib/supabase/server";

// Solo para rutas de API. Devuelve el id del supernutriólogo en sesión, o null si quien llama no lo es.
// El rol se lee de la base de datos con la sesión validada (no de datos que mande el navegador).
export async function exigirSuper(): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: perfil } = await supabase.from("perfiles").select("rol").eq("id", user.id).maybeSingle();
  return perfil?.rol === "supernutriologo" ? user.id : null;
}

export type DatosNutriologo = { nombre: string; apellido: string; celular: string; correo: string; escuela: string; cedula: string; carrera: string };

// Valida y limpia los datos de un nutriólogo; devuelve el mensaje de error o los datos limpios.
export function leerNutriologo(d: Record<string, unknown>): { error: string } | { datos: DatosNutriologo } {
  const nombre = String(d.nombre ?? "").trim().slice(0, 80);
  const apellido = String(d.apellido ?? "").trim().slice(0, 80);
  const celular = String(d.celular ?? "").replace(/\D/g, "");
  const correo = String(d.correo ?? "").trim().toLowerCase();
  const escuela = String(d.escuela ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  const cedula = String(d.cedula ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const carrera = String(d.carrera ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (!nombre || !apellido) return { error: "Nombre y apellido son obligatorios." };
  if (celular.length !== 10) return { error: "El celular debe tener 10 dígitos." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return { error: "El correo electrónico no es válido." };
  if (escuela.length < 3) return { error: "Escribe el nombre de la escuela donde estudió." };
  if (!/^[A-Z0-9]{5,15}$/.test(cedula)) return { error: "La cédula profesional debe ser alfanumérica (letras y números, de 5 a 15 caracteres)." };
  if (carrera.length < 3) return { error: "Escribe el nombre de la carrera que estudió." };
  return { datos: { nombre, apellido, celular, correo, escuela, cedula, carrera } };
}
