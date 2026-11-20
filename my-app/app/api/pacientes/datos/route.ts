import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { descifrarFila, edadDe } from "@/lib/pacientesCifrado";

const UUID = /^[0-9a-f-]{36}$/i;
const sinCache = { "Cache-Control": "no-store" };

// Devuelve los datos de pacientes ya descifrados. Se leen con la sesión de quien pregunta, así que las políticas (RLS) deciden de quién:
// el nutriólogo solo recibe a SUS pacientes y el paciente solo a sí mismo. Sin "ids" devuelve todos los que esa persona puede ver.
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: sinCache });

  const cuerpo = await req.json().catch(() => ({}));
  const ids: unknown = cuerpo?.ids;
  if (ids !== undefined && (!Array.isArray(ids) || ids.length > 1000 || ids.some((i) => typeof i !== "string" || !UUID.test(i)))) {
    return NextResponse.json({ error: "Solicitud no válida." }, { status: 400, headers: sinCache });
  }

  let consulta = supabase.from("clientes").select("id, nombre, apellido, telefono, correo, colonia, municipio, codigo_postal, fecha_nacimiento, genero, estado_civil, motivo_consulta, estatus, historia");
  if (Array.isArray(ids)) consulta = consulta.in("id", ids);
  const { data, error } = await consulta;
  if (error) {
    console.error("Pacientes: error de consulta:", error.message);
    return NextResponse.json({ error: "No se pudo cargar la información del paciente." }, { status: 500, headers: sinCache });
  }
  try {
    const pacientes: Record<string, unknown> = {};
    for (const fila of data ?? []) {
      const p = descifrarFila(fila as { id: string } & Record<string, unknown>);
      pacientes[fila.id] = { ...p, edad: edadDe(p.fecha_nacimiento) };
    }
    return NextResponse.json({ pacientes }, { headers: sinCache });
  } catch (e) {
    console.error("Pacientes: no se pudo descifrar:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se pudo leer la información del paciente. Avisa al administrador." }, { status: 500, headers: sinCache });
  }
}
