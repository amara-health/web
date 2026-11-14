import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { exigirSuper } from "@/lib/super";
import { calcularEstadisticas } from "@/lib/estadisticas";

// Estadísticas agregadas de todos los pacientes. Solo el supernutriólogo. No se piden nombres, teléfonos ni correos de pacientes.
export async function GET() {
  if (!(await exigirSuper())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const admin = createAdminClient();
  const [n, c, m, ci, d] = await Promise.all([
    admin.from("perfiles").select("id, nombre, apellido").eq("rol", "nutriologo"),
    // La edad no es una columna de "clientes" (se calcula en la vista clientes_v).
    admin.from("clientes_v").select("id, nutriologo_id, genero, edad, estado_civil, historia"),
    admin.from("medidas").select("cliente_id, tipo, peso, imc, c_cintura, created_at"),
    admin.from("citas").select("nutriologo_id, estado, satisfaccion"),
    admin.from("dietas").select("kcal, objetivo, alcance"),
  ]);
  const fallo = n.error || c.error || m.error || ci.error || d.error;
  if (fallo) {
    console.error("Estadísticas: error de consulta:", fallo.message);
    return NextResponse.json({ error: "No se pudieron cargar las estadísticas." }, { status: 500 });
  }
  return NextResponse.json(calcularEstadisticas({ nutriologos: n.data ?? [], clientes: c.data ?? [], medidas: m.data ?? [], citas: ci.data ?? [], dietas: d.data ?? [] }), { headers: { "Cache-Control": "no-store" } });
}
