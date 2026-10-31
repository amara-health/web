import type { ComidaDieta } from "@/lib/dieta";

// Revisión automática: busca en el menú generado los alimentos que el paciente no debe comer (alergias e intolerancias).
// Es una ayuda, no una garantía: reconoce palabras y familias comunes, pero no todas las variantes. La revisión final es del nutriólogo.
export type AlertaAlergia = { dia: string; momento: string; alimento: string; motivo: string };

const quitarAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const raiz = (t: string) => quitarAcentos(t).trim().replace(/(es|s)$/, ""); // "nueces" -> "nuec", "camarones" -> "camaron"

// Familias de alimentos que suelen escribirse con otro nombre (lactosa -> leche, queso...).
const FAMILIAS: Record<string, string[]> = {
  lactosa: ["leche", "queso", "yogur", "yogurt", "crema", "mantequilla", "lacteo", "requeson", "helado"],
  lacteo: ["leche", "queso", "yogur", "yogurt", "crema", "mantequilla", "requeson", "helado"],
  gluten: ["trigo", "pan", "pasta", "harina de trigo", "tortilla de harina", "avena", "cebada", "centeno", "galleta", "cereal", "espagueti", "tostada de harina"],
  trigo: ["trigo", "pan", "pasta", "harina de trigo", "tortilla de harina", "galleta", "espagueti"],
  marisco: ["camaron", "pulpo", "calamar", "langosta", "cangrejo", "ostion", "almeja", "mejillon", "jaiba", "callo"],
  crustaceo: ["camaron", "langosta", "cangrejo", "jaiba"],
  "fruto seco": ["nuez", "almendra", "pistache", "avellana", "pecana", "macadamia", "castana"],
  nuez: ["nuez", "almendra", "pistache", "avellana", "pecana", "macadamia"],
  cacahuate: ["cacahuate", "mani"],
  pescado: ["pescado", "atun", "salmon", "tilapia", "sardina", "mojarra", "huachinango", "bacalao", "filete de pescado"],
  huevo: ["huevo", "clara", "yema", "omelette", "mayonesa"],
  soya: ["soya", "soja", "tofu", "edamame"],
};

// Alimentos que mencionan el término pero NO lo contienen: "yogur sin lactosa", "leche deslactosada", "granola sin nuez", "crema de cacahuate".
function esSeguro(texto: string, base: string, familiaLactosa: boolean): boolean {
  const b = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(^|[^a-z])(sin|libre de|libre)\\s+(?:[a-z]+\\s+){0,2}${b}`).test(texto)) return true;
  if (familiaLactosa) {
    if (/deslactosad|sin lactosa|libre de lactosa/.test(texto)) return true;
    if (/(crema|mantequilla) de (cacahuate|mani|coco|ajonjoli|cacao|girasol|semilla)/.test(texto)) return true;
  }
  return false;
}

export function revisarAlergias(dias: Record<string, ComidaDieta[]>, terminos: { termino: string; tipo: string }[]): AlertaAlergia[] {
  const reglas = terminos
    .map(({ termino, tipo }) => {
      const base = raiz(termino);
      const familia = Object.entries(FAMILIAS).find(([k]) => base.includes(raiz(k)) || raiz(k).includes(base))?.[1] ?? [];
      return { termino, tipo, base, lactosa: /lactos|lacteo/.test(base), palabras: [...new Set([base, ...familia.map(quitarAcentos)])].filter((p) => p.length >= 3) };
    })
    .filter((r) => r.palabras.length);

  const alertas: AlertaAlergia[] = [];
  for (const [dia, comidas] of Object.entries(dias)) {
    for (const c of comidas) {
      const alimentos = [c.nombre ?? "", ...c.grupos.flatMap((g) => g.items.map((i) => i.alimento))].filter(Boolean);
      for (const alimento of alimentos) {
        const t = quitarAcentos(alimento);
        const r = reglas.find((x) => x.palabras.some((p) => new RegExp(`(^|[^a-z])${p}`).test(t)) && !esSeguro(t, x.base, x.lactosa));
        if (r && !alertas.some((a) => a.dia === dia && a.momento === c.momento && a.alimento === alimento)) {
          alertas.push({ dia, momento: c.momento, alimento, motivo: `${r.tipo}: ${r.termino}` });
        }
      }
    }
  }
  return alertas;
}

// Palabras relacionadas con un término (lactosa -> leche, queso...). Sirven para decirle al modelo qué evitar.
export function derivadosDe(termino: string): string[] {
  const base = raiz(termino);
  return Object.entries(FAMILIAS).find(([k]) => base.includes(raiz(k)) || raiz(k).includes(base))?.[1] ?? [];
}
