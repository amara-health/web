import { createAdminClient } from "@/lib/supabase/admin";

// Registra una acción del supernutriólogo en la bitácora (las de nutriólogos y pacientes las registran triggers de la base de datos).
// Nunca lanza error: la bitácora no debe impedir que la acción se complete. No guardes datos de pacientes aquí.
export async function registrarBitacora(actorId: string, r: { nutriologoId?: string | null; entidad: string; entidadId?: string | null; accion: string; detalle?: Record<string, unknown> }) {
  try {
    const admin = createAdminClient();
    const nombreDe = async (id: string | null | undefined) => {
      if (!id) return null;
      const { data } = await admin.from("perfiles").select("nombre, apellido").eq("id", id).maybeSingle();
      return [data?.nombre, data?.apellido].filter(Boolean).join(" ") || null;
    };
    const { error } = await admin.from("bitacora").insert({
      actor_id: actorId,
      actor_rol: "supernutriologo",
      actor_nombre: await nombreDe(actorId),
      nutriologo_id: r.nutriologoId ?? null,
      nutriologo_nombre: await nombreDe(r.nutriologoId),
      entidad: r.entidad,
      entidad_id: r.entidadId ?? null,
      accion: r.accion,
      detalle: r.detalle ?? {},
    });
    if (error) console.error("Bitácora:", error.message);
  } catch (e) {
    console.error("Bitácora:", e instanceof Error ? e.message : e);
  }
}
