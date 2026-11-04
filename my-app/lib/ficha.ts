import { SECCIONES, analisisDe, estructuradosDe, frecuenciaDe, slug, type Analisis, type Frecuencia } from "@/lib/historia";

// Toda la ficha del paciente organizada por secciones (solo los datos que sí se llenaron). La usan la vista del paciente y la del nutriólogo.
export type Ficha = {
  nombre: string; apellido: string; fecha_nacimiento: string; edad: number; genero: string; estado_civil: string; telefono: string; correo: string;
  colonia: string; municipio: string; codigo_postal: string; motivo_consulta: string; historia: Record<string, unknown> | null;
};
export type Seccion = { titulo: string; campos: [string, string][]; analisis?: Analisis[]; etiquetas?: { titulo: string; valores: string[] }[]; frecuencia?: Frecuencia[] };

// Condiciones, alergias e intolerancias que sí tienen datos.
function etiquetasDe(historia: Record<string, unknown>) {
  const e = estructuradosDe(historia);
  return [
    { titulo: "Condiciones de salud", valores: e.condiciones },
    { titulo: "Alergias alimentarias", valores: e.alergias },
    { titulo: "Intolerancias", valores: e.intolerancias },
  ].filter((x) => x.valores.length);
}

// Del formulario de alta se muestran solo los datos que sí se llenaron.
export function seccionesDe(f: Ficha): Seccion[] {
  const generales: Seccion = {
    titulo: "Datos generales",
    campos: [
      ["Nombre", `${f.nombre} ${f.apellido ?? ""}`.trim()],
      ["Fecha de nacimiento", new Date(`${f.fecha_nacimiento}T00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })],
      ["Edad", `${f.edad} años`],
      ["Género", f.genero],
      ["Estado civil", f.estado_civil],
      ["Teléfono", f.telefono],
      ["Correo electrónico", f.correo],
      ["Dirección", `${f.colonia}, ${f.municipio}, C.P. ${f.codigo_postal}`],
      ["Motivo de consulta", f.motivo_consulta],
    ],
  };
  const historia = f.historia ?? {};
  const resto = SECCIONES.slice(1)
    .map((s): Seccion => ({
      titulo: s.titulo,
      campos: s.campos.flatMap(([etiqueta]) => {
        const v = historia[slug(etiqueta)];
        return typeof v === "string" && v ? [[etiqueta, v] as [string, string]] : [];
      }),
      analisis: s.analisis ? analisisDe(historia) : undefined,
      etiquetas: s.estructurado ? etiquetasDe(historia) : undefined,
      frecuencia: s.campos.some(([, t]) => t === "frecuencia") ? frecuenciaDe(historia) : undefined,
    }))
    .filter((s) => s.campos.length || s.analisis?.length || s.etiquetas?.length || s.frecuencia?.length);
  return [generales, ...resto];
}

