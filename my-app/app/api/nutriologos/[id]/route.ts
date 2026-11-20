import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generarContrasena } from "@/lib/contrasena";
import { exigirSuper, leerNutriologo } from "@/lib/super";
import { registrarBitacora } from "@/lib/bitacora";

const UUID = /^[0-9a-f-]{36}$/i;

// Devuelve el nutriólogo si existe y de verdad es nutriólogo (nunca se toca a otro supernutriólogo ni a pacientes por esta ruta).
async function buscar(id: string) {
  const { data } = await createAdminClient().from("perfiles").select("id, rol, correo").eq("id", id).maybeSingle();
  return data?.rol === "nutriologo" ? data : null;
}

// Editar datos; con "bloquear: true/false" bloquea o desbloquea la cuenta; con "restablecer: true" genera una contraseña nueva (se muestra una sola vez).
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const superId = await exigirSuper();
  if (!superId) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Solicitud no válida." }, { status: 400 });
  const actual = await buscar(id);
  if (!actual) return NextResponse.json({ error: "Nutriólogo no encontrado." }, { status: 404 });
  const d = await req.json().catch(() => null);
  if (!d || typeof d !== "object") return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });
  const admin = createAdminClient();

  // Bloquear o desbloquear: la cuenta bloqueada pierde el acceso de inmediato (lo aplica la base de datos); sus pacientes y datos no se tocan.
  if (typeof d.bloquear === "boolean") {
    const motivo = String(d.motivo ?? "").trim().replace(/\s+/g, " ").slice(0, 300);
    const cambios = d.bloquear ? { bloqueado: true, bloqueado_en: new Date().toISOString(), motivo_bloqueo: motivo || null } : { bloqueado: false, bloqueado_en: null, motivo_bloqueo: null };
    const { error } = await admin.from("perfiles").update(cambios).eq("id", id);
    if (error) return NextResponse.json({ error: d.bloquear ? "No se pudo bloquear al nutriólogo." : "No se pudo desbloquear al nutriólogo." }, { status: 500 });
    await registrarBitacora(superId, { nutriologoId: id, entidad: "nutriologo", entidadId: id, accion: d.bloquear ? "Bloqueó a un nutriólogo" : "Desbloqueó a un nutriólogo", detalle: d.bloquear && motivo ? { motivo } : {} });
    return NextResponse.json({ ok: true });
  }

  if (d.restablecer === true) {
    const nueva = generarContrasena();
    const { error } = await admin.auth.admin.updateUserById(id, { password: nueva });
    if (error) return NextResponse.json({ error: "No se pudo restablecer la contraseña." }, { status: 500 });
    await registrarBitacora(superId, { nutriologoId: id, entidad: "nutriologo", entidadId: id, accion: "Restableció la contraseña de un nutriólogo" });
    return NextResponse.json({ ok: true, contrasena: nueva });
  }

  const v = leerNutriologo(d);
  if ("error" in v) return NextResponse.json({ error: v.error }, { status: 400 });
  if (v.datos.correo !== actual.correo) {
    const { error } = await admin.auth.admin.updateUserById(id, { email: v.datos.correo, email_confirm: true });
    if (error) {
      const yaExiste = /registered|already|exists/i.test(error.message);
      return NextResponse.json({ error: yaExiste ? "Ese correo ya está registrado." : "No se pudo cambiar el correo." }, { status: yaExiste ? 409 : 500 });
    }
  }
  const { error } = await admin.from("perfiles").update(v.datos).eq("id", id);
  if (error) return NextResponse.json({ error: "No se pudieron guardar los cambios." }, { status: 500 });
  await registrarBitacora(superId, { nutriologoId: id, entidad: "nutriologo", entidadId: id, accion: "Editó los datos de un nutriólogo", detalle: { campos: Object.keys(v.datos) } });
  return NextResponse.json({ ok: true });
}

// Eliminar: se bloquea si el nutriólogo tiene pacientes, porque borrarlo eliminaría también sus fichas, citas y dietas.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const superId = await exigirSuper();
  if (!superId) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Solicitud no válida." }, { status: 400 });
  if (!(await buscar(id))) return NextResponse.json({ error: "Nutriólogo no encontrado." }, { status: 404 });
  const admin = createAdminClient();
  const { count } = await admin.from("clientes").select("id", { count: "exact", head: true }).eq("nutriologo_id", id);
  if (count) return NextResponse.json({ error: `Este nutriólogo tiene ${count} ${count === 1 ? "paciente" : "pacientes"}. Eliminarlo borraría también sus fichas, citas y dietas, así que no se permite.` }, { status: 409 });
  const quien = await admin.from("perfiles").select("nombre, apellido").eq("id", id).maybeSingle(); // se lee antes de borrar para que el renglón conserve el nombre
  const { error } = await admin.auth.admin.deleteUser(id); // borra la cuenta y, en cascada, su perfil
  if (error) return NextResponse.json({ error: "No se pudo eliminar al nutriólogo." }, { status: 500 });
  await registrarBitacora(superId, { nutriologoId: id, entidad: "nutriologo", entidadId: id, accion: "Eliminó a un nutriólogo", detalle: { nombre: [quien.data?.nombre, quien.data?.apellido].filter(Boolean).join(" ") } });
  return NextResponse.json({ ok: true });
}
