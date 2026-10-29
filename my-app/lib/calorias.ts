// Meta diaria de calorías: fórmula de Mifflin-St Jeor × factor de actividad, ajustada por objetivo.
// Es una sugerencia: el nutriólogo puede cambiarla antes de generar la dieta (por ejemplo en embarazo o lactancia).
export const OBJETIVOS = [
  { id: "bajar", etiqueta: "Bajar de peso" },
  { id: "mantener", etiqueta: "Mantener peso" },
  { id: "subir", etiqueta: "Subir de peso" },
  { id: "otro", etiqueta: "Otro (indícalo en las notas)" },
] as const;

export const ACTIVIDADES = [
  { id: "sedentario", etiqueta: "Sedentario (poco o nada de ejercicio)", factor: 1.2 },
  { id: "ligero", etiqueta: "Ligero (1 a 3 días por semana)", factor: 1.375 },
  { id: "moderado", etiqueta: "Moderado (3 a 5 días por semana)", factor: 1.55 },
  { id: "intenso", etiqueta: "Intenso (6 a 7 días por semana)", factor: 1.725 },
] as const;

export type ObjetivoId = (typeof OBJETIVOS)[number]["id"];
export type ActividadId = (typeof ACTIVIDADES)[number]["id"];

export const KCAL_MIN = 800;
export const KCAL_MAX = 5000;

export function calcularKcal(d: { genero?: string | null; edad?: number | null; pesoKg?: number | null; tallaCm?: number | null; actividad: ActividadId; objetivo: ObjetivoId }): number | null {
  const { edad, pesoKg, tallaCm } = d;
  if (!edad || !pesoKg || !tallaCm || edad <= 0 || pesoKg <= 0 || tallaCm <= 0) return null;
  const ajuste = /^m/i.test(d.genero ?? "") ? 5 : /^f/i.test(d.genero ?? "") ? -161 : -78; // masculino / femenino / otro (promedio)
  const tmb = 10 * pesoKg + 6.25 * tallaCm - 5 * edad + ajuste;
  const gasto = tmb * (ACTIVIDADES.find((a) => a.id === d.actividad)?.factor ?? 1.2);
  let meta = gasto;
  if (d.objetivo === "bajar") meta = Math.max(gasto - 500, tmb, 1200);
  if (d.objetivo === "subir") meta = gasto + 400;
  return Math.min(KCAL_MAX, Math.max(KCAL_MIN, Math.round(meta / 50) * 50));
}

// Reparto de macronutrientes (porcentaje de las calorías). Es una sugerencia por objetivo; el nutriólogo puede cambiarla.
export type Macros = { p: number; c: number; g: number }; // proteínas, carbohidratos, grasas (%)
export const MACROS_POR_OBJETIVO: Record<ObjetivoId, Macros> = {
  bajar: { p: 25, c: 45, g: 30 },
  mantener: { p: 20, c: 50, g: 30 },
  subir: { p: 20, c: 55, g: 25 },
  otro: { p: 20, c: 50, g: 30 },
};
export const KCAL_POR_GRAMO = { p: 4, c: 4, g: 9 };

// Gramos al día de cada macronutriente para una meta de calorías.
export const gramosDe = (kcal: number, m: Macros) => ({
  p: Math.round((kcal * m.p) / 100 / KCAL_POR_GRAMO.p),
  c: Math.round((kcal * m.c) / 100 / KCAL_POR_GRAMO.c),
  g: Math.round((kcal * m.g) / 100 / KCAL_POR_GRAMO.g),
});

// Válido si cada porcentaje está entre 5 y 70 y la suma es 100.
export const macrosValidos = (m: Macros) => [m.p, m.c, m.g].every((v) => Number.isInteger(v) && v >= 5 && v <= 70) && m.p + m.c + m.g === 100;
