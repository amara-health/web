// Sistema Mexicano de Alimentos Equivalentes (SMAE), 5.ª edición (Pérez Lizaur y Palacios González, 2022).
// El catálogo (alimentos.json) se extrajo del libro por OCR y solo incluye filas cuya energía cuadra con sus macronutrientes.
// Los cálculos de equivalentes los hace este código; la IA solo elige alimentos del catálogo.
import alimentosJson from "./alimentos.json";
import type { Macros } from "@/lib/calorias";
import { gramosDe } from "@/lib/calorias";

export type SubgrupoId =
  | "verduras" | "frutas" | "cereales_sin_grasa" | "cereales_con_grasa" | "leguminosas"
  | "aoa_muy_bajo" | "aoa_bajo" | "aoa_moderado" | "aoa_alto"
  | "leche_descremada" | "leche_semidescremada" | "leche_entera" | "leche_con_azucar"
  | "grasas_sin_proteina" | "grasas_con_proteina" | "azucares_sin_grasa" | "azucares_con_grasa";

// Aporte promedio de UN equivalente por subgrupo (valores del SMAE). kcal, proteínas, lípidos e hidratos de carbono (g).
export const SUBGRUPOS: Record<SubgrupoId, { nombre: string; kcal: number; p: number; l: number; hc: number }> = {
  verduras: { nombre: "Verduras", kcal: 25, p: 2, l: 0, hc: 4 },
  frutas: { nombre: "Frutas", kcal: 60, p: 0, l: 0, hc: 15 },
  cereales_sin_grasa: { nombre: "Cereales sin grasa", kcal: 70, p: 2, l: 0, hc: 15 },
  cereales_con_grasa: { nombre: "Cereales con grasa", kcal: 115, p: 2, l: 5, hc: 15 },
  leguminosas: { nombre: "Leguminosas", kcal: 120, p: 8, l: 1, hc: 20 },
  aoa_muy_bajo: { nombre: "Origen animal, muy bajo aporte de grasa", kcal: 40, p: 7, l: 1, hc: 0 },
  aoa_bajo: { nombre: "Origen animal, bajo aporte de grasa", kcal: 55, p: 7, l: 3, hc: 0 },
  aoa_moderado: { nombre: "Origen animal, moderado aporte de grasa", kcal: 75, p: 7, l: 5, hc: 0 },
  aoa_alto: { nombre: "Origen animal, alto aporte de grasa", kcal: 100, p: 7, l: 8, hc: 0 },
  leche_descremada: { nombre: "Leche descremada", kcal: 95, p: 9, l: 2, hc: 12 },
  leche_semidescremada: { nombre: "Leche semidescremada", kcal: 110, p: 9, l: 4, hc: 12 },
  leche_entera: { nombre: "Leche entera", kcal: 150, p: 9, l: 8, hc: 12 },
  leche_con_azucar: { nombre: "Leche con azúcar", kcal: 200, p: 8, l: 5, hc: 30 },
  grasas_sin_proteina: { nombre: "Grasas sin proteína", kcal: 45, p: 0, l: 5, hc: 0 },
  grasas_con_proteina: { nombre: "Grasas con proteína", kcal: 70, p: 3, l: 5, hc: 3 },
  azucares_sin_grasa: { nombre: "Azúcares sin grasa", kcal: 40, p: 0, l: 0, hc: 10 },
  azucares_con_grasa: { nombre: "Azúcares con grasa", kcal: 85, p: 0, l: 5, hc: 10 },
};

export type Alimento = { id: number; grupo: SubgrupoId; alimento: string; cantidad: number; unidad: string; kcal: number; prot: number; lip: number; hc: number };

const UNIDADES_OK = /^(taza|tazas|pieza|piezas|pza|pzas|cda|cdas|cdita|cditas|gramos|gramo|g|rebanada|rebanadas|reb|lata|vaso|barra|lonja|lonjas|sobre)$/i;
const ABREV: Record<string, string> = { taza: "tza", tazas: "tza", pieza: "pza", piezas: "pza", pza: "pza", pzas: "pza", cda: "cda", cdas: "cda", cdita: "cdita", cditas: "cdita", gramos: "gr", gramo: "gr", g: "gr", rebanada: "reb", rebanadas: "reb", reb: "reb" };

// Catálogo utilizable: la porción del libro debe quedar cerca del aporte de un equivalente de su subgrupo.
export const CATALOGO: Alimento[] = (alimentosJson as { grupo: string; alimento: string; cantidad: number; unidad: string; kcal: number; prot: number; lip: number; hc: number }[])
  .map((a, id) => ({ id, grupo: a.grupo as SubgrupoId, alimento: a.alimento, cantidad: a.cantidad, unidad: a.unidad, kcal: a.kcal, prot: a.prot, lip: a.lip, hc: a.hc }))
  .filter((a) => {
    const s = SUBGRUPOS[a.grupo];
    if (!s) return false;
    // El OCR dejó algunos nombres con símbolos o letras repetidas que no son palabras reales: se descartan.
    if (/[\'"`´¿?|\\_*=<>~^]/.test(a.alimento) || /(.)\1\1|ii|uu|jj|hh|qq|ww/i.test(a.alimento)) return false;
    if (a.alimento.length < 3 || a.alimento.length > 60 || !(a.cantidad > 0) || !UNIDADES_OK.test(a.unidad.replace(/\.$/, ""))) return false;
    return Math.abs(a.kcal - s.kcal) <= Math.max(s.kcal * 0.3, 8);
  });
export const ALIMENTO_POR_ID = new Map(CATALOGO.map((a) => [a.id, a]));

const FRACCIONES: [number, string][] = [[0.125, "1/8"], [0.25, "1/4"], [1 / 3, "1/3"], [0.5, "1/2"], [2 / 3, "2/3"], [0.75, "3/4"]];
export function cantidadTxt(q: number): string {
  const entero = Math.floor(q + 1e-6);
  const resto = q - entero;
  if (resto < 0.04) return String(entero);
  const fr = FRACCIONES.find(([v]) => Math.abs(v - resto) < 0.04);
  if (fr) return entero ? `${entero} ${fr[1]}` : fr[1];
  return String(Math.round(q * 10) / 10);
}
// "1 pza" de 1 equivalente -> con 2 equivalentes, "2 pza".
export const porcionTxt = (a: Alimento, equivalentes: number) => `${cantidadTxt(a.cantidad * equivalentes)} ${ABREV[a.unidad.toLowerCase().replace(/\.$/, "")] ?? a.unidad}`;

// ───────────── Plan de equivalentes del día ─────────────
export type PlanEquivalentes = Partial<Record<SubgrupoId, number>>;
const limitar = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

export function totalesDe(plan: PlanEquivalentes) {
  let kcal = 0, p = 0, l = 0, hc = 0;
  for (const [id, n] of Object.entries(plan) as [SubgrupoId, number][]) {
    const s = SUBGRUPOS[id];
    kcal += s.kcal * n; p += s.p * n; l += s.l * n; hc += s.hc * n;
  }
  return { kcal, p, l, hc };
}

// Reparte los equivalentes del día a partir de la meta de calorías y de los gramos de cada macronutriente.
export function planDelDia(kcal: number, macros: Macros): PlanEquivalentes {
  const g = gramosDe(kcal, macros);
  const V = limitar(Math.round(kcal / 500), 3, 6);
  const F = limitar(Math.round(kcal / 700), 2, 5);
  const Lg = kcal >= 1300 ? 1 : 0;
  const Lc = kcal >= 2200 ? 2 : 1;
  let C = Math.max(1, Math.round((g.c - 4 * V - 15 * F - 20 * Lg - 12 * Lc) / 15));
  const prot = (c: number) => 2 * V + 2 * c + 8 * Lg + 9 * Lc;
  let A = Math.max(2, Math.round((g.p - prot(C)) / 7));
  const lipBase = (a: number, m: number) => 1 * Lg + 2 * Lc + 3 * a + 2 * m;
  // Más alimentos moderados en grasa solo si hacen falta para llegar a los lípidos objetivo.
  const tope = Math.max(2, Math.round(kcal / 350));
  let M = 0;
  let G = Math.max(1, Math.round((g.g - lipBase(A, 0)) / 5));
  while (G > tope && M < A) { M++; G = Math.max(1, Math.round((g.g - lipBase(A, M)) / 5)); }
  const armar = (): PlanEquivalentes => ({
    verduras: V, frutas: F, cereales_sin_grasa: C, leguminosas: Lg || undefined, aoa_bajo: A - M || undefined, aoa_moderado: M || undefined,
    leche_descremada: Lc, grasas_sin_proteina: G,
  });
  // Ajuste fino con los cereales para acercar las calorías a la meta (±3 %).
  for (let i = 0; i < 8; i++) {
    const t = totalesDe(armar()).kcal;
    if (t < kcal * 0.97) C++;
    else if (t > kcal * 1.03 && C > 1) C--;
    else break;
  }
  const plan = armar();
  for (const k of Object.keys(plan) as SubgrupoId[]) if (!plan[k]) delete plan[k];
  return plan;
}

// ───────────── Reparto por tiempo de comida ─────────────
export const TIEMPOS = ["Desayuno", "Colación 1", "Comida", "Colación 2 (Pre-entreno)", "Cena"] as const;
// Peso de cada tiempo de comida por subgrupo: Desayuno, Colación 1, Comida, Colación 2, Cena.
const PESOS: Partial<Record<SubgrupoId, number[]>> = {
  verduras: [0.2, 0, 0.4, 0, 0.4],
  frutas: [0.35, 0.3, 0, 0.35, 0],
  cereales_sin_grasa: [0.3, 0.1, 0.3, 0.1, 0.2],
  leguminosas: [0, 0, 0.6, 0, 0.4],
  aoa_bajo: [0.25, 0, 0.45, 0, 0.3],
  aoa_moderado: [0.1, 0, 0.5, 0, 0.4],
  leche_descremada: [0.5, 0, 0, 0.25, 0.25],
  grasas_sin_proteina: [0.25, 0, 0.4, 0.1, 0.25],
};
function repartir(total: number, pesos: number[]): number[] {
  const crudo = pesos.map((w) => w * total);
  const base = crudo.map(Math.floor);
  let faltan = total - base.reduce((a, b) => a + b, 0);
  const orden = crudo.map((v, i) => ({ i, r: v - Math.floor(v) })).filter((x) => pesos[x.i] > 0).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; faltan > 0 && orden.length; k++, faltan--) base[orden[k % orden.length].i]++;
  return base;
}
export type Hueco = { subgrupo: SubgrupoId; equivalentes: number };
export function huecosPorComida(plan: PlanEquivalentes): Hueco[][] {
  const comidas: Hueco[][] = TIEMPOS.map(() => []);
  for (const [id, n] of Object.entries(plan) as [SubgrupoId, number][]) {
    const reparto = repartir(n, PESOS[id] ?? [0.2, 0.2, 0.2, 0.2, 0.2]);
    reparto.forEach((eq, i) => {
      // Un hueco no pasa de 3 equivalentes: más se divide en dos alimentos.
      let resto = eq;
      while (resto > 0) { const x = Math.min(3, resto); comidas[i].push({ subgrupo: id, equivalentes: x }); resto -= x; }
    });
  }
  return comidas;
}
