// Secciones del formulario de historia clínica. Las usan AddClient (alta) y ProfileClient (lectura).
export type Tipo = "text" | "date" | "number" | "area" | "email" | "tel" | "cp" | "select" | "radio" | "frecuencia";

// Opciones de los campos de selección (también las usa ClientPlan al editar).
export const SI_NO = ["Sí", "No"];
export const GENEROS = ["Femenino", "Masculino", "Otro"];
export const ESTADOS_CIVILES = ["Soltero/a", "Casado/a", "Divorciado/a", "Viudo/a", "Unión libre / Concubinato"];
export type Campo = [string, Tipo?, string[]?];
export type Seccion = { titulo: string; obligatoria?: boolean; campos: Campo[]; analisis?: boolean; estructurado?: boolean };

// Condiciones de salud, alergias e intolerancias se capturan como listas (no como texto libre) para que la dieta las respete con claridad.
export const CONDICIONES = [
  "Diabetes",
  "Hipertensión",
  "Dislipidemia (colesterol o triglicéridos altos)",
  "Hipotiroidismo",
  "Gastritis o colitis",
  "Síndrome de ovario poliquístico",
  "Enfermedad renal",
];
export type Estructurados = { condiciones: string[]; alergias: string[]; intolerancias: string[] };
export const MAX_LISTA = 20;

// Limpia una lista de textos cortos: sin vacíos ni repetidos. Devuelve null si no es una lista.
export function limpiarLista(crudo: unknown, max = MAX_LISTA, largo = 60): string[] | null {
  if (crudo == null) return [];
  if (!Array.isArray(crudo)) return null;
  const vistos = new Set<string>();
  const lista: string[] = [];
  for (const v of crudo) {
    const t = typeof v === "string" ? v.trim().slice(0, largo) : "";
    if (!t || vistos.has(t.toLowerCase())) continue;
    vistos.add(t.toLowerCase());
    lista.push(t);
  }
  return lista.slice(0, max);
}

// Lee condiciones, alergias e intolerancias de la historia. Las fichas anteriores guardaban las alergias como texto libre; se separan por comas.
export function estructuradosDe(historia: Record<string, unknown> | null | undefined): Estructurados {
  const h = historia ?? {};
  const alergiasViejas = typeof h.alergias_alimentarias === "string" ? h.alergias_alimentarias.split(/[,;\n]+|\s+y\s+/i) : [];
  return {
    condiciones: (limpiarLista(h.condiciones) ?? []).filter((c) => CONDICIONES.includes(c)),
    alergias: (Array.isArray(h.alergias) ? limpiarLista(h.alergias) : limpiarLista(alergiasViejas)) ?? [],
    intolerancias: limpiarLista(h.intolerancias) ?? [],
  };
}

// Un análisis clínico (laboratorio u otra prueba). Un paciente puede tener varios; se guardan en historia.analisis.
// archivo / archivo_nombre: PDF opcional del estudio; lo pone el servidor al registrar al paciente (ruta en el almacenamiento privado y nombre original).
export type Analisis = { parametro: string; fecha: string; resultado: string; referencia: string; interpretacion: string; archivo?: string; archivo_nombre?: string };
export const RUTA_PDF = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.pdf$/;
export const MAX_PDF_BYTES = 3 * 1024 * 1024; // 3 MB por PDF
export const MAX_PDF_TOTAL = 4 * 1024 * 1024; // 4 MB por registro (límite habitual de las plataformas de despliegue: 4.5 MB)
export const ANALISIS_VACIO: Analisis = { parametro: "", fecha: "", resultado: "", referencia: "", interpretacion: "" };
export const MAX_ANALISIS = 30;

const cortar = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Valida y limpia una lista de análisis. Devuelve null si alguno no trae parámetro y resultado.
export function limpiarAnalisis(crudo: unknown): Analisis[] | null {
  if (crudo == null) return [];
  if (!Array.isArray(crudo) || crudo.length > MAX_ANALISIS) return null;
  const lista: Analisis[] = [];
  for (const a of crudo as Record<string, unknown>[]) {
    const fila = { parametro: cortar(a?.parametro, 100), fecha: cortar(a?.fecha, 10), resultado: cortar(a?.resultado, 100), referencia: cortar(a?.referencia, 100), interpretacion: cortar(a?.interpretacion, 500) };
    if (!fila.parametro && !fila.resultado && !fila.fecha && !fila.referencia && !fila.interpretacion) continue; // fila vacía
    if (!fila.parametro || !fila.resultado) return null;
    const archivo = typeof a?.archivo === "string" && RUTA_PDF.test(a.archivo) ? { archivo: a.archivo, archivo_nombre: cortar(a?.archivo_nombre, 120) || "analisis.pdf" } : {};
    lista.push({ ...fila, ...archivo });
  }
  return lista;
}

// Lee los análisis de la historia. Las fichas anteriores guardaban un solo análisis en campos sueltos; se leen también.
export function analisisDe(historia: Record<string, unknown> | null | undefined): Analisis[] {
  const h = historia ?? {};
  const lista = limpiarAnalisis(h.analisis);
  if (lista && lista.length) return lista;
  const viejo = { parametro: cortar(h.parametro, 100), fecha: cortar(h.fecha_de_la_prueba, 10), resultado: cortar(h.resultado, 100), referencia: cortar(h.valor_de_referencia, 100), interpretacion: cortar(h.interpretacion, 500) };
  return viejo.parametro && viejo.resultado ? [viejo] : [];
}

// Frecuencia de consumo por grupos de alimentos: una fila por grupo, con cuántas veces por mes o semana y cuáles alimentos.
export const GRUPOS_FRECUENCIA = [
  "Verduras", "Frutas", "C y T s/g", "C y T c/g", "Leguminosas", "Carnes rojas", "Aves", "Huevo", "Pescados", "Mariscos", "Embutidos",
  "Leche y derivados", "Aceites y grasas sin proteína", "Aceites y grasas con proteína", "Azúcares sin grasa", "Azúcares con grasa", "Sustituto de azúcar", "Agua natural (ml)",
];
export type Frecuencia = { grupo: string; veces: string; cuales: string };
export const FRECUENCIA_VACIA: Frecuencia[] = GRUPOS_FRECUENCIA.map((grupo) => ({ grupo, veces: "", cuales: "" }));

// Valida la tabla: solo grupos conocidos, textos cortos y sin filas vacías. Devuelve null si algo no es válido.
export function limpiarFrecuencia(crudo: unknown): Frecuencia[] | null {
  if (crudo == null) return [];
  if (!Array.isArray(crudo) || crudo.length > GRUPOS_FRECUENCIA.length) return null;
  const vistos = new Set<string>();
  const filas: Frecuencia[] = [];
  for (const f of crudo as Record<string, unknown>[]) {
    const grupo = typeof f?.grupo === "string" ? f.grupo : "";
    if (!GRUPOS_FRECUENCIA.includes(grupo) || vistos.has(grupo)) return null;
    vistos.add(grupo);
    const fila = { grupo, veces: cortar(f.veces, 40), cuales: cortar(f.cuales, 200) };
    if (fila.veces || fila.cuales) filas.push(fila);
  }
  return filas;
}

export const frecuenciaDe = (historia: Record<string, unknown> | null | undefined): Frecuencia[] => limpiarFrecuencia((historia ?? {}).frecuencia_consumo) ?? [];

export const SECCIONES: Seccion[] = [
  {
    titulo: "Datos generales e historia personal",
    obligatoria: true,
    campos: [["Nombre del paciente"], ["Apellido del paciente"], ["Fecha de nacimiento", "date"], ["Género", "select", GENEROS], ["Colonia"], ["Municipio"], ["Código postal", "cp"], ["Teléfono", "tel"], ["Correo electrónico", "email"], ["Estado civil", "select", ESTADOS_CIVILES], ["Motivo de consulta", "area"]],
  },
  {
    titulo: "Salud personal y familiar",
    campos: [["Antecedentes médicos personales", "area"], ["Antecedentes médicos familiares (padres, hermanos, abuelos)", "area"], ["Cáncer (tipo)"], ["Otras enfermedades", "area"], ["Embarazos", "number"], ["Hijos", "number"], ["Cesáreas", "number"], ["Abortos", "number"]],
    estructurado: true,
  },
  {
    titulo: "Historia social",
    campos: [["Dinero para alimentos en casa por día", "number"], ["Personas que viven en el hogar", "number"], ["Ocupación"], ["Cuenta con apoyo médico social"]],
  },
  {
    titulo: "Experiencia dietética",
    campos: [["Tratamientos nutricionales previos", "area"], ["Número de veces", "number"], ["Acudió con nutriólogo", "radio", SI_NO], ["Tipo de tratamiento"], ["Edad de inicio", "number"], ["Resultados obtenidos", "area"]],
  },
  {
    titulo: "Conocimientos, creencias y actitudes",
    campos: [["Motivaciones para el tratamiento", "area"], ["Barreras o complicaciones esperadas", "area"], ["Alternativas", "area"], ["Importancia del cambio (1-10)", "number"], ["Disposición al cambio (1-10)", "number"], ["Expectativas de avance", "area"], ["Percepción de su estado de salud"], ["Percepción de hábitos alimenticios", "area"], ["Peso ideal", "number"], ["Conformidad con su apariencia"], ["Culpa relacionada con la comida"]],
  },
  {
    titulo: "Comportamiento alimentario",
    campos: [["Comidas al día", "number"], ["Hora de mayor apetito"], ["Comidas fuera de casa", "area"], ["Tiempo promedio de comida"], ["Percepción del apetito"], ["Saciedad"], ["Se acuesta después de comer"], ["Preferencias alimentarias", "area"], ["Aversiones alimentarias", "area"], ["Alimentos eliminados", "area"], ["Influencia del estado de ánimo"], ["Antojos menstruales"], ["Quién prepara los alimentos"], ["Sal extra"], ["Aceites y cocciones más usados", "area"]],
  },
  {
    titulo: "Ingestión de alimentos y bebidas",
    campos: [["Recordatorio 24 h: desayuno", "area"], ["Recordatorio 24 h: comida", "area"], ["Recordatorio 24 h: cena", "area"], ["Recordatorio 24 h: colaciones", "area"], ["Consumo de agua natural"], ["Frecuencia de consumo por grupos de alimentos", "frecuencia"], ["Alcohol"], ["Cafeína"], ["Tabaco"], ["Drogas"]],
  },
  {
    titulo: "Medicamentos y suplementos",
    campos: [["Fármacos", "area"], ["Suplementos, complementos y vitaminas", "area"], ["Anticonceptivos"], ["Lactancia"], ["Embarazo actual"], ["Climaterio o menopausia"]],
  },
  {
    titulo: "Actividad física y descanso",
    campos: [["Actividad física (tipo, frecuencia, duración)", "area"], ["Horas de sueño", "number"], ["Uso de televisión o computadora"], ["Ocupaciones en día habitual y fin de semana", "area"]],
  },
  {
    titulo: "Datos bioquímicos y pruebas médicas",
    campos: [],
    analisis: true,
  },
  {
    titulo: "Historial de peso y hallazgos físicos",
    campos: [["Peso máximo (kg)", "number"], ["Peso mínimo (kg)", "number"], ["Peso habitual (kg)", "number"], ["Peso deseado (kg)", "number"], ["Cambios recientes de peso", "area"], ["Indicadores físicos (ojos, boca, uñas, piel, cabello)", "area"], ["Presión arterial"], ["Glucosa capilar"], ["Problemas gastrointestinales", "area"]],
  },
];

export const slug = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
