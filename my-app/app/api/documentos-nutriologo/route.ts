import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { registrarBitacora } from "@/lib/bitacora";

// Documentos profesionales del nutriólogo (cédula, título, constancias...): hasta 5 PDF de máximo 5 MB.
// El bucket es privado: el nutriólogo solo VE los suyos; únicamente el supernutriólogo puede subirlos y borrarlos (al registrar o editar al nutriólogo).
export const MAX_DOCS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const UUID = /^[0-9a-f-]{36}$/i;
const BUCKET = "documentos-nutriologo";
const json = (o: unknown, status = 200) => NextResponse.json(o, { status });

async function quien() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: perfil } = await supabase.from("perfiles").select("rol").eq("id", user.id).maybeSingle();
  return perfil?.rol === "nutriologo" || perfil?.rol === "supernutriologo" ? { id: user.id, rol: perfil.rol as string } : null;
}

// GET                       -> lista de documentos (los propios; el super pasa ?nutriologoId=)
// GET ?abrir=<idDocumento>  -> redirige a un enlace temporal (2 min) del PDF
export async function GET(req: Request) {
  const u = await quien();
  if (!u) return json({ error: "No autorizado" }, 401);
  const url = new URL(req.url);
  const pedido = url.searchParams.get("nutriologoId");
  const duenio = u.rol === "supernutriologo" ? pedido : u.id;
  if (!duenio || !UUID.test(duenio)) return json({ error: "Solicitud no válida" }, 400);
  const admin = createAdminClient();

  const abrir = url.searchParams.get("abrir");
  if (abrir) {
    if (!UUID.test(abrir)) return json({ error: "Solicitud no válida" }, 400);
    const { data: doc } = await admin.from("nutriologo_documentos").select("archivo").eq("id", abrir).eq("nutriologo_id", duenio).maybeSingle();
    if (!doc) return json({ error: "No encontrado" }, 404);
    const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(doc.archivo, 120);
    if (error || !data?.signedUrl) return json({ error: "No se pudo abrir el PDF." }, 500);
    return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
  }

  const { data, error } = await admin.from("nutriologo_documentos").select("id, nombre, tamano, created_at").eq("nutriologo_id", duenio).order("created_at");
  if (error) return json({ error: "No se pudieron cargar los documentos." }, 500);
  return json({ documentos: data ?? [], max: MAX_DOCS });
}

// Comprueba que el destino exista y sea nutriólogo (los documentos nunca se asocian a pacientes ni a otro supernutriólogo).
async function nutriologoValido(admin: ReturnType<typeof createAdminClient>, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return false;
  const { data } = await admin.from("perfiles").select("rol").eq("id", id).maybeSingle();
  return data?.rol === "nutriologo";
}

// POST multipart: campos "archivo" (un PDF por petición) y "nutriologoId". Solo el supernutriólogo.
export async function POST(req: Request) {
  const u = await quien();
  if (!u || u.rol !== "supernutriologo") return json({ error: "No autorizado" }, 403);
  const form = await req.formData().catch(() => null);
  const f = form?.get("archivo");
  const destino = form?.get("nutriologoId");
  if (!(f instanceof File)) return json({ error: "Elige un archivo PDF." }, 400);
  if (f.size === 0 || f.size > MAX_BYTES) return json({ error: "Cada PDF debe pesar máximo 5 MB." }, 400);
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") return json({ error: "Solo se permiten archivos PDF." }, 400);

  const admin = createAdminClient();
  if (!(await nutriologoValido(admin, destino))) return json({ error: "Nutriólogo no encontrado." }, 404);
  const nutriId = destino as string;
  const { count } = await admin.from("nutriologo_documentos").select("id", { count: "exact", head: true }).eq("nutriologo_id", nutriId);
  if ((count ?? 0) >= MAX_DOCS) return json({ error: `Este nutriólogo ya tiene ${MAX_DOCS} documentos. Elimina uno para subir otro.` }, 409);

  const ruta = `${nutriId}/${randomUUID()}.pdf`;
  const { error: errSubida } = await admin.storage.from(BUCKET).upload(ruta, bytes, { contentType: "application/pdf", upsert: false });
  if (errSubida) return json({ error: "No se pudo subir el archivo. Inténtalo de nuevo." }, 500);
  const nombre = (f.name || "documento.pdf").replace(/[^\w .()-]/g, "_").slice(0, 120) || "documento.pdf";
  const { error: errFila } = await admin.from("nutriologo_documentos").insert({ nutriologo_id: nutriId, nombre, archivo: ruta, tamano: f.size });
  if (errFila) {
    await admin.storage.from(BUCKET).remove([ruta]);
    return json({ error: /Máximo 5/.test(errFila.message) ? `Este nutriólogo ya tiene ${MAX_DOCS} documentos.` : "No se pudo guardar el documento." }, /Máximo 5/.test(errFila.message) ? 409 : 500);
  }
  await registrarBitacora(u.id, { nutriologoId: nutriId, entidad: "documento", accion: "Subió un documento de un nutriólogo", detalle: { nombre } });
  return json({ ok: true });
}

// DELETE ?id=<idDocumento>&nutriologoId=<id>. Solo el supernutriólogo.
export async function DELETE(req: Request) {
  const u = await quien();
  if (!u || u.rol !== "supernutriologo") return json({ error: "No autorizado" }, 403);
  const params = new URL(req.url).searchParams;
  const id = params.get("id") ?? "";
  const nutriId = params.get("nutriologoId") ?? "";
  if (!UUID.test(id) || !UUID.test(nutriId)) return json({ error: "Solicitud no válida" }, 400);
  const admin = createAdminClient();
  const { data: doc } = await admin.from("nutriologo_documentos").select("archivo, nombre").eq("id", id).eq("nutriologo_id", nutriId).maybeSingle();
  if (!doc) return json({ error: "No encontrado" }, 404);
  await admin.storage.from(BUCKET).remove([doc.archivo]);
  const { error } = await admin.from("nutriologo_documentos").delete().eq("id", id).eq("nutriologo_id", nutriId);
  if (error) return json({ error: "No se pudo eliminar." }, 500);
  await registrarBitacora(u.id, { nutriologoId: nutriId, entidad: "documento", accion: "Eliminó un documento de un nutriólogo", detalle: { nombre: doc.nombre } });
  return json({ ok: true });
}
