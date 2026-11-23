// Campos del formulario antropométrico: [columna en la tabla medidas, etiqueta, unidad].
// Solo peso, talla e IMC son obligatorios; todo lo demás es opcional.
export const MEDIDAS_OBLIGATORIAS: [string, string, string][] = [["peso", "Peso", "kg"], ["talla", "Talla", "cm"], ["imc", "IMC", ""]];
export const MEDIDAS_OPCIONALES: [string, string, string][] = [
  ["complexion", "Complexión", ""], ["circ_muneca", "Circunferencia de muñeca", "cm"],
  ["c_cintura", "C. cintura", "cm"], ["c_cadera", "C. cadera", "cm"], ["c_pierna", "C. pierna", "cm"],
  ["c_pantorrilla", "C. pantorrilla", "cm"], ["cmb", "CMB", "cm"], ["pct", "PCT", "mm"], ["pcb", "PCB", "mm"], ["pcse", "PCSE", "mm"],
  ["pcsi", "PCSI", "mm"], ["grasa_pct", "Grasa", "%"], ["agua_pct", "Agua", "%"],
  ["masa_muscular_kg", "M. muscular", "kg"], ["masa_muscular_pct", "M. muscular", "%"], ["grasa_kg", "Grasa", "kg"],
];
export const CAMPOS_MEDIDAS: [string, string, string][] = [...MEDIDAS_OBLIGATORIAS, ...MEDIDAS_OPCIONALES];
export const COLUMNAS_OBLIGATORIAS = MEDIDAS_OBLIGATORIAS.map(([k]) => k);

// La complexión no es un número: tiene tres opciones fijas.
export const COMPLEXIONES: [string, string][] = [["chica", "Chica"], ["mediana", "Mediana"], ["grande", "Grande"]];

// Lee el formulario de medidas: peso, talla e IMC deben ser números mayores que 0; lo opcional vacío se guarda como nulo.
export function leerMedidas(f: FormData): { fila?: Record<string, number | string | null>; error?: string } {
  const fila: Record<string, number | string | null> = {};
  for (const [k, n] of MEDIDAS_OBLIGATORIAS) {
    const v = Number(f.get(k));
    if (String(f.get(k) ?? "").trim() === "" || Number.isNaN(v) || v <= 0) return { error: `Escribe un valor válido en ${n}.` };
    fila[k] = v;
  }
  for (const [k, n] of MEDIDAS_OPCIONALES) {
    const crudo = String(f.get(k) ?? "").trim();
    if (k === "complexion") {
      if (crudo && !COMPLEXIONES.some(([v]) => v === crudo)) return { error: "La complexión debe ser chica, mediana o grande." };
      fila[k] = crudo || null;
    } else if (crudo === "") fila[k] = null;
    else {
      const v = Number(crudo);
      if (Number.isNaN(v) || v < 0) return { error: `Revisa el valor de ${n}.` };
      fila[k] = v;
    }
  }
  return { fila };
}

export const COLUMNAS_MEDIDAS = CAMPOS_MEDIDAS.map(([k]) => k).join(", ");

export type Medidas = { tipo: string; [columna: string]: number | string | null };
export type Metrica = { n: string; u: string; ini: number; act: number; mejor: "baja" | "sube"; sinInicio?: boolean; sinActual?: boolean };

// Medidas que se muestran en los gráficos: [columna, nombre, unidad, qué cambio es una mejora].
const RESUMEN: [string, string, string, "baja" | "sube"][] = [
  ["peso", "Peso", "kg", "baja"],
  ["grasa_pct", "Grasa", "%", "baja"],
  ["imc", "IMC", "", "baja"],
  ["c_cintura", "Cintura", "cm", "baja"],
  ["masa_muscular_kg", "Masa muscular", "kg", "sube"],
  ["agua_pct", "Agua", "%", "sube"],
];

// Compara los datos de inicio con los más recientes. Sin datos actuales, usa los de inicio (cambio = 0).
export function construirMetricas(inicio?: Medidas | null, actual?: Medidas | null): Metrica[] {
  if (!inicio) return [];
  const base = actual ?? inicio;
  return RESUMEN.flatMap(([k, n, u, mejor]) => {
    const i = inicio[k];
    const a = base[k];
    // Se muestra toda medida que tenga valor en el inicio o en la actual. Si falta uno de los dos, se usa el otro (cambio = 0) y se marca para la tabla.
    const ini = i ?? a;
    const act = a ?? i;
    if (ini == null || act == null || Number(ini) === 0) return [];
    return [{ n, u, ini: Number(ini), act: Number(act), mejor, sinInicio: i == null, sinActual: a == null }];
  });
}

// Para el PDF: todas las medidas numéricas registradas (no solo el resumen de las gráficas).
export type MetricaPdf = { n: string; u: string; ini: number | null; prev: number | null; act: number | null; mejor: "baja" | "sube" | "neutro" };
const SUBE_PDF = new Set(["masa_muscular_kg", "masa_muscular_pct", "agua_pct"]);
const NEUTRO_PDF = new Set(["talla", "circ_muneca", "cmb", "c_pierna", "c_pantorrilla"]);
// Tres momentos: inicio (primer registro del paciente), última visita (el registro anterior al actual) y actual (el más reciente).
export function construirMetricasPdf(inicio?: Medidas | null, actual?: Medidas | null, previa?: Medidas | null): MetricaPdf[] {
  if (!inicio && !actual) return [];
  const num = (m: Medidas | null | undefined, k: string) => {
    const v = m?.[k];
    return v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v);
  };
  const campos = CAMPOS_MEDIDAS.filter(([k]) => k !== "complexion");
  const repetidos = new Set(campos.map(([, n]) => n).filter((n, i, a) => a.indexOf(n) !== i));
  return campos.flatMap(([k, n, u]) => {
    // Si una medida falta en algún momento, se usa el valor más cercano que sí exista (cambio = 0) en lugar de dejar rayas.
    const i0 = num(inicio, k);
    const p0 = num(previa, k);
    const a0 = num(actual, k);
    if (i0 == null && p0 == null && a0 == null) return [];
    const ini = i0 ?? p0 ?? a0;
    const act = a0 ?? p0 ?? i0;
    const prev = p0 ?? i0 ?? a0;
    const nombre = repetidos.has(n) && u ? `${n} (${u})` : n;
    return [{ n: nombre, u, ini, prev, act, mejor: SUBE_PDF.has(k) ? ("sube" as const) : NEUTRO_PDF.has(k) ? ("neutro" as const) : ("baja" as const) }];
  });
}

// Registro de medidas ligado a una cita (para el historial de citas).
export type MedidasDeCita = { cita_id: string; peso: number | null; imc: number | null; grasa_pct: number | null; sin_cambios: boolean };
export const COLUMNAS_MEDIDAS_CITA = "cita_id, peso, imc, grasa_pct, sin_cambios";

// Texto corto: "Peso 70 kg · IMC 24.1 · Grasa 25 %". Si hay varios registros de una misma cita, usar el más reciente.
export function resumenMedidas(m: MedidasDeCita): string {
  const n = (v: number | null) => (v == null ? null : Number(v).toLocaleString("es-MX", { maximumFractionDigits: 1 }));
  return [m.peso != null && `Peso ${n(m.peso)} kg`, m.imc != null && `IMC ${n(m.imc)}`, m.grasa_pct != null && `Grasa ${n(m.grasa_pct)} %`].filter(Boolean).join(" · ");
}

// Porcentaje = parte (kg) / peso (kg) × 100, con un decimal. Se usa para masa muscular y grasa. Devuelve null si faltan datos.
export const PCT_AUTOMATICOS: [string, string][] = [["masa_muscular_kg", "masa_muscular_pct"], ["grasa_kg", "grasa_pct"]];
export function calcularPct(kg: unknown, peso: unknown): string | null {
  if (String(kg ?? "").trim() === "") return null;
  const k = Number(kg);
  const p = Number(peso);
  if (!(k >= 0) || !(p > 0)) return null;
  return ((k / p) * 100).toFixed(1);
}

// IMC = peso (kg) / talla (m)², con un decimal. Devuelve null si faltan datos o la talla no parece estar en centímetros (50 a 250).
export function calcularImc(peso: unknown, talla: unknown): string | null {
  const p = Number(peso);
  const t = Number(talla);
  if (!(p > 0) || !(t >= 50 && t <= 250)) return null;
  return (p / ((t / 100) * (t / 100))).toFixed(1);
}

// Punto de partida de cada medida: el registro de inicio y, para lo que ese registro no trae (nulo), el primer registro posterior que sí lo tiene.
// Así una medida que se empezó a capturar después de la primera consulta también muestra su cambio, en lugar de quedarse en 0.
export function completarInicio(inicio: Medidas | null, fila: Medidas | null | undefined): Medidas | null {
  if (!inicio || !fila) return inicio;
  const copia: Medidas = { ...inicio };
  for (const [k] of CAMPOS_MEDIDAS) if (copia[k] == null && fila[k] != null) copia[k] = fila[k];
  return copia;
}
// filas va de la más reciente a la más antigua (como llegan de la base de datos).
export function inicioEfectivo(filas: Medidas[]): Medidas | null {
  const ini = filas.find((x) => x.tipo === "inicio") ?? null;
  return [...filas].reverse().reduce<Medidas | null>((acc, f) => (f.tipo === "inicio" ? acc : completarInicio(acc, f)), ini);
}
