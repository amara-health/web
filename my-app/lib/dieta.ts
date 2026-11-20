// Estructura de la dieta semanal. La usan la ruta de Gemini, la pantalla del nutriólogo, el PDF y la vista del paciente.
// Formato: una dieta = días -> comidas; cada comida tiene (opcionalmente) un nombre de platillo y grupos de alimentos con porción.
export const DIAS_DIETA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
// Días que se pidieron al generar: al menos uno, sin repetir, en el orden de la semana. null si no es válido.
export function diasValidos(x: unknown): string[] | null {
  if (!Array.isArray(x)) return null;
  const sel = DIAS_DIETA.filter((d) => x.includes(d));
  return sel.length && sel.length === new Set(x).size ? sel : null;
}
export const MOMENTOS_DIETA = ["Desayuno", "Colación 1", "Comida", "Colación 2 (Pre-entreno)", "Cena"];
export const MOMENTOS_CON_PLATILLO = ["Desayuno", "Comida", "Cena"]; // las colaciones también llevan nombre, pero lo arma el código // llevan nombre de platillo (y, a futuro, imagen)

// Alcance de la dieta: qué tiempos principales lleva (al menos uno) y cuántas colaciones (0 a 3).
export const TIEMPOS_PRINCIPALES = ["Desayuno", "Comida", "Cena"] as const;
export type TiempoPrincipal = (typeof TIEMPOS_PRINCIPALES)[number];
export type Alcance = { tiempos: TiempoPrincipal[]; colaciones: number };
export const MAX_COLACIONES = 3;
export const ALCANCE_COMPLETO: Alcance = { tiempos: [...TIEMPOS_PRINCIPALES], colaciones: 2 };
export function alcanceValido(a: unknown): Alcance | null {
  const o = a as { tiempos?: unknown; colaciones?: unknown } | null;
  if (!o || !Array.isArray(o.tiempos)) return null;
  const tiempos = TIEMPOS_PRINCIPALES.filter((t) => (o.tiempos as unknown[]).includes(t));
  const colaciones = Number(o.colaciones);
  if (!tiempos.length || tiempos.length !== new Set(o.tiempos as unknown[]).size) return null;
  if (!Number.isInteger(colaciones) || colaciones < 0 || colaciones > MAX_COLACIONES) return null;
  return { tiempos, colaciones };
}
// Lista ordenada de tiempos de comida de una dieta. Las colaciones se acomodan entre comidas: después del desayuno, después de la comida y después de la cena.
export function momentosDe(a: Alcance): string[] {
  const huecos = ["Desayuno", "post-desayuno", "Comida", "post-comida", "Cena", "post-cena"];
  const colocadas = new Set(["post-desayuno", "post-comida", "post-cena"].slice(0, a.colaciones));
  let n = 0;
  return huecos.flatMap((h) => (colocadas.has(h) ? [`Colación ${++n}`] : (TIEMPOS_PRINCIPALES as readonly string[]).includes(h) && a.tiempos.includes(h as TiempoPrincipal) ? [h] : []));
}
export const MEDIDAS_TXT = "Tza 250 ml, cda 15 gr, cdita 5 gr";

// subgrupo y equivalentes los pone el generador; permiten cambiar el ingrediente por otro del mismo subgrupo conservando la cantidad.
// nutr: estimación de lo que aporta ESA porción de ESE alimento. undefined = aún sin calcular; null = no se pudo estimar.
export type Nutrimentos = { kcal: number; proteinas: number; carbohidratos: number; grasas: number };
export type ItemDieta = { alimento: string; porcion: string; subgrupo?: string; equivalentes?: number; nutr?: Nutrimentos | null };
export type GrupoDieta = { titulo: string | null; items: ItemDieta[] };
export type ComidaDieta = {
  momento: string;
  nombre: string | null; // nombre del platillo (solo desayuno y comida)
  imagen: string | null; // reservado: ruta de la imagen del platillo cuando se agregue esa función
  grupos: GrupoDieta[];
  detalle: string; // texto plano de la comida; lo siguen usando las vistas que solo leen texto
};
// Totales por día: suma de lo que la IA estimó para cada alimento al generar; no se recalculan al editar porciones.
export type Totales = { kcal: number; proteinas: number; carbohidratos: number; grasas: number };

// Lee un aporte nutrimental venido de la IA o de la base de datos; devuelve null si no es válido.
export function nutrimentosValidos(v: unknown): Nutrimentos | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const lim = (x: unknown, max: number) => { const n = Number(x); return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 10) / 10 : null; };
  const kcal = lim(o.kcal, 3000), proteinas = lim(o.proteinas, 300), carbohidratos = lim(o.carbohidratos, 500), grasas = lim(o.grasas, 300);
  return kcal === null || proteinas === null || carbohidratos === null || grasas === null ? null : { kcal, proteinas, carbohidratos, grasas };
}
// Suma lo que aportan los ingredientes que ya tienen dato (los demás no suman).
export function sumarNutrimentos(comidas: ComidaDieta[]): Totales {
  const t = comidas.flatMap((c) => c.grupos.flatMap((g) => g.items)).reduce((a, it) => (it.nutr ? { k: a.k + it.nutr.kcal, p: a.p + it.nutr.proteinas, hc: a.hc + it.nutr.carbohidratos, l: a.l + it.nutr.grasas } : a), { k: 0, p: 0, hc: 0, l: 0 });
  return { kcal: Math.round(t.k), proteinas: Math.round(t.p), carbohidratos: Math.round(t.hc), grasas: Math.round(t.l) };
}
export const textoNutr = (n: Nutrimentos) => `${Math.round(n.kcal)} kcal · P ${Math.round(n.proteinas)} · C ${Math.round(n.carbohidratos)} · G ${Math.round(n.grasas)} g`;
export type MetaDieta = { kcal: number; macros: { p: number; c: number; g: number } };
// (Heredado) Detalle de dietas antiguas armadas con equivalentes; las dietas nuevas ya no lo traen.
export type ItemSmae = { subgrupo: string; subgrupoNombre: string; alimento: string; porcion: string; equivalentes: number; kcal: number; prot: number; lip: number; hc: number };
export type SmaeInfo = {
  plan: Record<string, { nombre: string; equivalentes: number; kcal: number; p: number; l: number; hc: number }>; // por subgrupo: equivalentes al día y aporte de UN equivalente
  comidas: { momento: string; huecos: { subgrupoNombre: string; equivalentes: number }[] }[];
  dias: Record<string, Record<string, ItemSmae[]>>; // día -> comida -> alimentos elegidos
};
export const MAX_RECOMENDACIONES = 10;
// Recomendaciones para el paciente: lista de textos cortos, sin vacíos, con tope de cantidad y de largo.
export function limpiarRecomendaciones(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string").map((x) => x.replace(/\s+/g, " ").trim().slice(0, 400)).filter(Boolean).slice(0, MAX_RECOMENDACIONES);
}

export type DietaGen = { nombre: string; resumen: string; recomendaciones?: string[]; alcance?: Alcance; alimentacion?: "omnivora" | "vegetariana" | "vegana"; dias: Record<string, ComidaDieta[]>; totales?: Record<string, Totales>; meta?: MetaDieta; smae?: SmaeInfo };

// "4 pzas" + "pan de caja" -> "4 pzas de pan de caja"; "al gusto" + "Sal" -> "Sal al gusto".
export const lineaItem = (it: ItemDieta) => (/^al gusto/i.test(it.porcion.trim()) ? `${it.alimento} ${it.porcion.trim()}` : `${it.porcion.trim() || "—"} de ${it.alimento}`);

export function detalleDe(c: { nombre: string | null; grupos: GrupoDieta[] }): string {
  const cuerpo = c.grupos.map((g) => `${g.titulo ? `${g.titulo}: ` : ""}${g.items.map(lineaItem).join(", ")}`).join(" · ");
  return c.nombre ? `${c.nombre} — ${cuerpo}` : cuerpo;
}
