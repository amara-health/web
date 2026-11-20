// Para el navegador: los datos personales del paciente están cifrados en la base de datos y solo el servidor puede leerlos.
// Estas funciones los piden (ya descifrados) y guardan los cambios a través de la API.

export type DatosPaciente = {
  id: string; nombre: string; apellido: string; telefono: string; correo: string; colonia: string; municipio: string; codigo_postal: string;
  fecha_nacimiento: string; edad: number | null; genero: string; estado_civil: string; motivo_consulta: string; estatus: string;
  historia: Record<string, unknown> | null;
};

// Sin "ids" devuelve todos los pacientes que quien pregunta puede ver (el paciente: solo él mismo).
export async function cargarPacientes(ids?: string[]): Promise<Record<string, DatosPaciente>> {
  if (ids && !ids.length) return {};
  const res = await fetch("/api/pacientes/datos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ids ? { ids: [...new Set(ids)] } : {}), cache: "no-store" });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(String(datos.error ?? "No se pudo cargar la información del paciente."));
  return (datos.pacientes ?? {}) as Record<string, DatosPaciente>;
}

export async function cargarPaciente(id: string): Promise<DatosPaciente | null> {
  return (await cargarPacientes([id]))[id] ?? null;
}

// Guarda cambios de la ficha (motivo, historia, nombre, teléfono...). Devuelve null si salió bien o el mensaje de error.
export async function guardarPaciente(id: string, campos: Record<string, unknown>): Promise<string | null> {
  try {
    const res = await fetch(`/api/pacientes/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(campos) });
    if (res.ok) return null;
    const datos = await res.json().catch(() => ({}));
    return String(datos.error ?? "No se pudieron guardar los datos.");
  } catch {
    return "No hay conexión. Inténtalo de nuevo.";
  }
}
