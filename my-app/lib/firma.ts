import type { SupabaseClient } from "@supabase/supabase-js";
import { construirMetricasPdf, type Medidas } from "@/lib/medidas";

// Datos para la firma del PDF de la dieta: nombre completo, escuela, carrera y cédula del nutriólogo.
// Si es el nutriólogo quien descarga, son los suyos; si es el paciente, los de su nutriólogo.
// Si la consulta falla (o aún no se ejecutó la migración 025), el PDF sale sin firma en lugar de fallar.
export async function cargarFirma(supabase: SupabaseClient): Promise<{ nombre: string; escuela: string | null; cedula: string | null; carrera: string | null } | undefined> {
  const t = performance.now();
  try {
    const { data } = await supabase.rpc("firma_nutriologo");
    console.log(`[PDF] consulta de la firma: ${Math.round(performance.now() - t)} ms`);
    const f = data as { nombre?: string | null; escuela?: string | null; cedula?: string | null; carrera?: string | null } | null;
    return f?.nombre ? { nombre: f.nombre, escuela: f.escuela ?? null, cedula: f.cedula ?? null, carrera: f.carrera ?? null } : undefined;
  } catch {
    return undefined;
  }
}

// Progreso para el PDF: cambio entre las medidas de inicio y las más recientes. Sin medidas de seguimiento, solo se avisa.
export function progresoPdf(inicio: Medidas | null, actual: Medidas | null, previa: Medidas | null = null) {
  return { metricas: inicio && actual ? construirMetricasPdf(inicio, actual, previa) : [], seguimiento: !!(inicio && actual) };
}
