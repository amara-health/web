import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { exigirSuper } from "@/lib/super";
import { calcularEstadisticas } from "@/lib/estadisticas";
import { descifrarValor, edadDe } from "@/lib/pacientesCifrado";

// Estadísticas agregadas de todos los pacientes. Solo el supernutriólogo. No se piden nombres, teléfonos ni correos de pacientes.
export async function GET() {
  if (!(await exigirSuper())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const admin = createAdminClient();
  const [n, c, m, ci, d] = await Promise.all([
    admin.from("perfiles").select("id, nombre, apellido").eq("rol", "nutriologo"),
    // Fecha de nacimiento e historia se guardan cifradas: se descifran aquí, solo para calcular la edad y los conteos. Nunca se piden nombres, teléfonos ni correos.
    admin.from("clientes").select("id, nutriologo_id, genero, fecha_nacimiento, estado_civil, historia"),
    admin.from("medidas").select("cliente_id, tipo, peso, imc, c_cintura, created_at"),
    admin.from("citas").select("nutriologo_id, estado, satisfaccion"),
    admin.from("dietas").select("kcal, objetivo, alcance"),
  ]);
  const fallo = n.error || c.error || m.error || ci.error || d.error;
  if (fallo) {
    console.error("Estadísticas: error de consulta:", fallo.message);
    return NextResponse.json({ error: "No se pudieron cargar las estadísticas." }, { status: 500 });
  }
  let clientes: { id: string; nutriologo_id: string; genero: string; edad: number | null; estado_civil: string; historia: Record<string, unknown> | null }[];
  try {
    clientes = (c.data ?? []).map((x) => ({
      id: x.id, nutriologo_id: x.nutriologo_id, genero: x.genero, estado_civil: x.estado_civil,
      edad: edadDe(descifrarValor(x.fecha_nacimiento, x.id, "fecha_nacimiento")),
      historia: descifrarValor(x.historia, x.id, "historia") as Record<string, unknown> | null,
    }));
  } catch (e) {
    console.error("Estadísticas: no se pudieron descifrar los datos:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se pudieron cargar las estadísticas." }, { status: 500 });
  }
  return NextResponse.json(calcularEstadisticas({ nutriologos: n.data ?? [], clientes, medidas: m.data ?? [], citas: ci.data ?? [], dietas: d.data ?? [] }), { headers: { "Cache-Control": "no-store" } });
}
