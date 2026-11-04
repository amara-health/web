// Meta diaria de calorías: GET = GEB + ETA + GEAF, ajustada por objetivo.
// Es una sugerencia: el nutriólogo puede cambiarla antes de generar la dieta (por ejemplo en embarazo o lactancia).
export const OBJETIVOS = [
  { id: "bajar", etiqueta: "Bajar de peso" },
  { id: "mantener", etiqueta: "Mantener peso" },
  { id: "subir", etiqueta: "Subir de peso" },
  { id: "otro", etiqueta: "Otro (indícalo en las notas)" },
] as const;

// Gasto energético de la actividad física (GEAF): porcentaje del gasto basal. Va del 10 % (sedentario) al 40 % (pesado).
// Los porcentajes de los niveles intermedios son una propuesta: confirmarlos con el criterio de la materia.
export const ACTIVIDADES = [
  { id: "sedentario", etiqueta: "10% SEDENTARIO: Trabajo sentado, tareas del hogar sencillas.", geaf: 0.1 },
  { id: "ligero", etiqueta: "20% LIGERO: Act. fisica extra diaria, tareas del hogar pesadas.", geaf: 0.2 },
  { id: "moderado", etiqueta: "30% MODERADO: Actividades laborales pesadas, atletas.", geaf: 0.3 },
  { id: "intenso", etiqueta: "40% PESADO: Actividades extenuantes, atleta alto rendimiento.", geaf: 0.4 },
] as const;

export type ObjetivoId = (typeof OBJETIVOS)[number]["id"];
export type ActividadId = (typeof ACTIVIDADES)[number]["id"];

export const KCAL_MIN = 800;
export const KCAL_MAX = 5000;

// Ecuaciones de Valencia (población mexicana) para el gasto energético basal: GEB = peso (kg) × a + b, por sexo y rango de edad.
// PENDIENTE: llenar con la tabla que usa la materia. Mientras esté vacía, el GEB se calcula con Mifflin-St Jeor y así se indica en pantalla.
// Ejemplo de fila: { sexo: "m", desde: 18, hasta: 29, a: 0, b: 0 }
export const TABLA_VALENCIA: { sexo: "m" | "f"; desde: number; hasta: number; a: number; b: number }[] = [];

export type DesgloseKcal = {
  geb: number; metodoGeb: "valencia" | "mifflin"; formulaGeb: string;
  eta: number; geaf: number; geafPct: number; get: number;
  ajusteObjetivo: number; meta: number;
};

// GET = GEB + ETA (10 % del GEB) + GEAF (10 a 40 % del GEB). Después se ajusta por objetivo y se redondea a múltiplos de 50.
export function desglosarKcal(d: { genero?: string | null; edad?: number | null; pesoKg?: number | null; tallaCm?: number | null; actividad: ActividadId; objetivo: ObjetivoId }): DesgloseKcal | null {
  const { edad, pesoKg, tallaCm } = d;
  if (!edad || !pesoKg || !tallaCm || edad <= 0 || pesoKg <= 0 || tallaCm <= 0) return null;
  const sexo = /^m/i.test(d.genero ?? "") ? "m" : /^f/i.test(d.genero ?? "") ? "f" : null;
  const fila = sexo ? TABLA_VALENCIA.find((r) => r.sexo === sexo && edad >= r.desde && edad <= r.hasta) : undefined;
  let geb: number, metodoGeb: DesgloseKcal["metodoGeb"], formulaGeb: string;
  if (fila) {
    geb = pesoKg * fila.a + fila.b;
    metodoGeb = "valencia";
    formulaGeb = `GEB = ${fila.a} × peso + ${fila.b}`;
  } else {
    const ajuste = sexo === "m" ? 5 : sexo === "f" ? -161 : -78;
    geb = 10 * pesoKg + 6.25 * tallaCm - 5 * edad + ajuste;
    metodoGeb = "mifflin";
    formulaGeb = "GEB = 10 × peso + 6.25 × talla − 5 × edad + ajuste por género";
  }
  const geafPct = ACTIVIDADES.find((a) => a.id === d.actividad)?.geaf ?? 0.1;
  const eta = geb * 0.1;
  const geaf = geb * geafPct;
  const get = geb + eta + geaf;
  let meta = get;
  if (d.objetivo === "bajar") meta = Math.max(get - 500, geb, 1200);
  if (d.objetivo === "subir") meta = get + 400;
  const redondeada = Math.min(KCAL_MAX, Math.max(KCAL_MIN, Math.round(meta / 50) * 50));
  return { geb, metodoGeb, formulaGeb, eta, geaf, geafPct, get, ajusteObjetivo: meta - get, meta: redondeada };
}

export const calcularKcal = (d: Parameters<typeof desglosarKcal>[0]): number | null => desglosarKcal(d)?.meta ?? null;

// Reparto de macronutrientes (porcentaje de las calorías). Es una sugerencia por objetivo; el nutriólogo puede cambiarla.
export type Macros = { p: number; c: number; g: number }; // proteínas, carbohidratos, grasas (%)
// Reparto por defecto: 50 % hidratos de carbono, 30 % lípidos y 20 % proteínas del gasto energético total. El nutriólogo puede cambiarlo.
const REPARTO_BASE: Macros = { p: 20, c: 50, g: 30 };
export const MACROS_POR_OBJETIVO: Record<ObjetivoId, Macros> = { bajar: REPARTO_BASE, mantener: REPARTO_BASE, subir: REPARTO_BASE, otro: REPARTO_BASE };
export const KCAL_POR_GRAMO = { p: 4, c: 4, g: 9 };

// Gramos al día de cada macronutriente para una meta de calorías.
export const gramosDe = (kcal: number, m: Macros) => ({
  p: Math.round((kcal * m.p) / 100 / KCAL_POR_GRAMO.p),
  c: Math.round((kcal * m.c) / 100 / KCAL_POR_GRAMO.c),
  g: Math.round((kcal * m.g) / 100 / KCAL_POR_GRAMO.g),
});

// Válido si cada porcentaje está entre 5 y 70 y la suma es 100.
export const macrosValidos = (m: Macros) => [m.p, m.c, m.g].every((v) => Number.isInteger(v) && v >= 5 && v <= 70) && m.p + m.c + m.g === 100;
