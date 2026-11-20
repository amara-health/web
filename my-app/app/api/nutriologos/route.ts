import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generarContrasena } from "@/lib/contrasena";
import { exigirSuper, leerNutriologo } from "@/lib/super";
import { registrarBitacora } from "@/lib/bitacora";

// Gestión de nutriólogos: solo el supernutriólogo. Cada ruta comprueba su rol en el servidor.
export async function GET() {
  if (!(await exigirSuper())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const admin = createAdminClient();
  const { data: nutris, error } = await admin.from("perfiles").select("id, nombre, apellido, celular, correo, escuela, cedula, carrera, bloqueado, bloqueado_en, motivo_bloqueo, created_at").eq("rol", "nutriologo").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "No se pudo cargar la lista." }, { status: 500 });
  const { data: clientes } = await admin.from("clientes").select("nutriologo_id");
  const conteo = new Map<string, number>();
  clientes?.forEach((c) => conteo.set(c.nutriologo_id, (conteo.get(c.nutriologo_id) ?? 0) + 1));
  const { data: docs } = await admin.from("nutriologo_documentos").select("nutriologo_id");
  const nDocs = new Map<string, number>();
  docs?.forEach((d) => nDocs.set(d.nutriologo_id, (nDocs.get(d.nutriologo_id) ?? 0) + 1));
  return NextResponse.json({ nutriologos: (nutris ?? []).map((n) => ({ ...n, pacientes: conteo.get(n.id) ?? 0, documentos: nDocs.get(n.id) ?? 0 })) });
}

export async function POST(req: Request) {
  const superId = await exigirSuper();
  if (!superId) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const d = await req.json().catch(() => null);
  if (!d || typeof d !== "object") return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });
  const v = leerNutriologo(d);
  if ("error" in v) return NextResponse.json({ error: v.error }, { status: 400 });

  const escrita = String(d.contrasena ?? "");
  if (escrita && escrita.length < 10) return NextResponse.json({ error: "La contraseña debe tener al menos 10 caracteres." }, { status: 400 });
  const contrasena = escrita || generarContrasena();

  // El trigger crear_perfil toma estos datos y crea el perfil con rol nutriólogo.
  const { data: creado, error } = await createAdminClient().auth.admin.createUser({
    email: v.datos.correo,
    password: contrasena,
    email_confirm: true,
    user_metadata: { rol: "nutriologo", nombre: v.datos.nombre, apellido: v.datos.apellido, celular: v.datos.celular, escuela: v.datos.escuela, cedula: v.datos.cedula, carrera: v.datos.carrera },
  });
  if (error) {
    const yaExiste = /registered|already|exists/i.test(error.message);
    return NextResponse.json({ error: yaExiste ? "Ese correo ya está registrado." : "No se pudo crear al nutriólogo. Inténtalo de nuevo." }, { status: yaExiste ? 409 : 500 });
  }
  await registrarBitacora(superId, { nutriologoId: creado?.user?.id, entidad: "nutriologo", entidadId: creado?.user?.id, accion: "Dio de alta a un nutriólogo", detalle: { contrasena: escrita ? "definida por el supernutriólogo" : "generada por el sistema" } });
  // La contraseña solo se devuelve si la generó el sistema, y se muestra una sola vez.
  return NextResponse.json({ ok: true, id: creado?.user?.id, contrasena: escrita ? undefined : contrasena });
}
