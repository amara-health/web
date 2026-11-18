import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { exigirSuper } from "@/lib/super";

const UUID = /^[0-9a-f-]{36}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const ENTIDADES = ["cita", "dieta", "paciente", "medidas", "nutriologo", "documento"];
const POR_PAGINA = 50;

// Bitácora de acciones. Solo el supernutriólogo. Filtros: nutriólogo, tipo, fechas; paginación con "antes" (id del último renglón visto).
export async function GET(req: Request) {
  if (!(await exigirSuper())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const q = new URL(req.url).searchParams;
  const nutriologo = q.get("nutriologo") ?? "";
  const entidad = q.get("entidad") ?? "";
  const desde = q.get("desde") ?? "";
  const hasta = q.get("hasta") ?? "";
  const antes = Number(q.get("antes") ?? "");
  if ((nutriologo && !UUID.test(nutriologo)) || (entidad && !ENTIDADES.includes(entidad)) || (desde && !FECHA.test(desde)) || (hasta && !FECHA.test(hasta)))
    return NextResponse.json({ error: "Filtros no válidos." }, { status: 400 });

  let consulta = createAdminClient()
    .from("bitacora")
    .select("id, creado_en, actor_rol, actor_nombre, nutriologo_id, nutriologo_nombre, cliente_codigo, entidad, accion, detalle")
    .order("id", { ascending: false })
    .limit(POR_PAGINA + 1);
  if (nutriologo) consulta = consulta.eq("nutriologo_id", nutriologo);
  if (entidad) consulta = consulta.eq("entidad", entidad);
  // Las fechas se toman en hora de México (UTC-6, sin horario de verano).
  if (desde) consulta = consulta.gte("creado_en", `${desde}T00:00:00-06:00`);
  if (hasta) consulta = consulta.lte("creado_en", `${hasta}T23:59:59.999-06:00`);
  if (Number.isFinite(antes) && antes > 0) consulta = consulta.lt("id", antes);

  const { data, error } = await consulta;
  if (error) {
    console.error("Bitácora: error de consulta:", error.message);
    return NextResponse.json({ error: "No se pudo cargar la bitácora." }, { status: 500 });
  }
  const filas = data ?? [];
  return NextResponse.json({ registros: filas.slice(0, POR_PAGINA), hayMas: filas.length > POR_PAGINA }, { headers: { "Cache-Control": "no-store" } });
}
