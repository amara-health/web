import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cifrarCampos } from "@/lib/pacientesCifrado";

const UUID = /^[0-9a-f-]{36}$/i;
const sinCache = { "Cache-Control": "no-store" };
const TEXTOS: Record<string, number> = { nombre: 80, apellido: 80, genero: 40, estado_civil: 40, colonia: 120, municipio: 120, motivo_consulta: 1000 };

// Guarda cambios en la ficha de un paciente, cifrando lo personal. Solo su nutriólogo (las políticas RLS impiden tocar a otros pacientes).
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: sinCache });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Solicitud no válida." }, { status: 400, headers: sinCache });

  const d = await req.json().catch(() => null);
  if (!d || typeof d !== "object" || Array.isArray(d)) return NextResponse.json({ error: "Datos no válidos." }, { status: 400, headers: sinCache });

  const cambios: Record<string, unknown> = {};
  for (const [k, max] of Object.entries(TEXTOS)) {
    if (d[k] === undefined) continue;
    const v = String(d[k]).trim().slice(0, max);
    if (!v) return NextResponse.json({ error: "Completa todos los campos." }, { status: 400, headers: sinCache });
    cambios[k] = v;
  }
  if (d.telefono !== undefined) {
    const t = String(d.telefono).replace(/\D/g, "");
    if (t.length !== 10) return NextResponse.json({ error: "El teléfono debe tener 10 dígitos." }, { status: 400, headers: sinCache });
    cambios.telefono = t;
  }
  if (d.codigo_postal !== undefined) {
    const cp = String(d.codigo_postal).trim();
    if (!/^\d{5}$/.test(cp)) return NextResponse.json({ error: "El código postal debe tener 5 dígitos." }, { status: 400, headers: sinCache });
    cambios.codigo_postal = cp;
  }
  if (d.fecha_nacimiento !== undefined) {
    const f = String(d.fecha_nacimiento).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || Number.isNaN(new Date(`${f}T00:00:00Z`).getTime())) return NextResponse.json({ error: "La fecha de nacimiento no es válida." }, { status: 400, headers: sinCache });
    cambios.fecha_nacimiento = f;
  }
  if (d.historia !== undefined) {
    if (!d.historia || typeof d.historia !== "object" || Array.isArray(d.historia) || JSON.stringify(d.historia).length > 200_000) return NextResponse.json({ error: "La historia clínica no es válida." }, { status: 400, headers: sinCache });
    cambios.historia = d.historia;
  }
  if (!Object.keys(cambios).length) return NextResponse.json({ error: "No hay cambios que guardar." }, { status: 400, headers: sinCache });

  try {
    const { data, error } = await supabase.from("clientes").update(cifrarCampos(id, cambios)).eq("id", id).select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) return NextResponse.json({ error: "Paciente no encontrado." }, { status: 404, headers: sinCache });
    return NextResponse.json({ ok: true }, { headers: sinCache });
  } catch (e) {
    console.error("Pacientes: no se pudo guardar:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se pudieron guardar los datos. Inténtalo de nuevo." }, { status: 500, headers: sinCache });
  }
}
