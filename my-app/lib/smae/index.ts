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

export type Alimento = { id: number; grupo: SubgrupoId; alimento: string; cantidad: number; unidad: string; kcal: number; prot: number; lip: number; hc: number; comun: boolean };

const UNIDADES_OK = /^(taza|tazas|pieza|piezas|pza|pzas|cda|cdas|cdita|cditas|gramos|gramo|g|rebanada|rebanadas|reb|lata|vaso|barra|lonja|lonjas|sobre)$/i;
const ABREV: Record<string, string> = { taza: "tza", tazas: "tza", pieza: "pza", piezas: "pza", pza: "pza", pzas: "pza", cda: "cda", cdas: "cda", cdita: "cdita", cditas: "cdita", gramos: "gr", gramo: "gr", g: "gr", rebanada: "reb", rebanadas: "reb", reb: "reb" };

export const sinAcentos = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Alimentos que no se ofrecen nunca en un menú: botanas, vísceras, embutidos grasosos, productos de marca y dulces.
const EXCLUIR = /tocino|longaniza|chorizo|chicharron|orejas|costill|escamol|corazon|higado|sesos|\bpata|patitas|cabeza|pancita|menudenc|molleja|ubre|lengua|tampico|salsa macha|coco de aceite|pellejo|papas (hojuelas|fritas|curly)|oblea|\bdona\b|pastel|bimbo|marinela|gansito|nugget|nuguet|salchicha|peperami|peperoni|pastrami|cheez|velveta|whiz|iguana|armadillo|avestruz|venado|faisan|jumiles|jaiba|\bsats\b|\boruga|chapulin|gusano/;

// Alimentos comunes y fáciles de conseguir en México, por subgrupo. La IA elige entre estos; solo si un subgrupo se queda sin opciones
// (por ejemplo por alergias) se usa el resto del catálogo. Las comparaciones se hacen sin acentos ni mayúsculas.
const COMUNES: Partial<Record<SubgrupoId, RegExp>> = {
  verduras: /^(acelga|apio crudo|brecoli|champi|chayote cocido|coliflor|col morada|crucetas|ejotes|espinaca|jitomate( bola)?$|lechuga (romana|italiana|francesa|larga|sangria)|nopal (cocido|crudo)$|pimiento (fresco|rojo|verde)|rabano|zanahoria (picada|rallada|baby)|berro|hongos crudos|calabaza de castilla|verdolaga cocida|pepinillos? crudos?)/,
  frutas: /^(arandano fresco|blueberries$|chabacano|ciruela criolla|durazno amarillo|frambuesa|fresa rebanada|gajos de (mandarina|naranja)|guayaba|kiwi|mamey|mandarina reyna|mango (manila|petacon|criol|ataulfo)|manzana (amarilla|golden|roja|verde|washington|granny)|melon (picado|verde picado)|naranja$|naranja valenciana|papaya picada|pera$|pera (bartlett|de agua|d'anjou|mantequilla)|platano$|platano manzano|platano morado|sandia picada|toronja$|toronja en gajos|tuna roja|uva (roja|blanca|con semilla)|zapote blanco)/,
  cereales_sin_grasa: /^(arroz (integral|precocido|salvaje) cocido|arroz cocido|avena en hojuelas|avena quaker$|bolillo( integral)?$|camote (amarillo|cocido)|cebada perla|cereal de avena|cereal sin azucar|espagueti (cocido|integral)|espaguetti (cocido|integral)|fusili cocido|galletas marias|galletas de maiz|hojuelas de (avena|7 fibras|trigo|salvado)|macarron (cocido|integral cocido)|palomitas( naturales| sin grasa)?$|pan (blanco|integral|de caja|de 7 granos|5 granos|tostado|negro|arabe integral|bagel integral|con salvado)|pasta (integral|de codito|cocida)|papa (cocida|hervida con piel|de agua|al horno)|papa de cambray|quinoa cruda|tortilla de maiz$|tortilla de maiz azul|tortilla$|tallarin cocido|crepas$)/,
  leguminosas: /^(alubia cocida|frijol (molido|promedio cocido)|garbanzo cocido|lenteja cocida|hummus|haba seca cocida)/,
  aoa_muy_bajo: /^(atun en agua|bacalao fresco|bistec de res|camaron (cocido|crudo)|clara de huevo|filete de (merluza|mero|pescado|res)|pechuga de (pavo|pollo)( sin piel)?$|pechuga sin piel$|pescado blanco|pollo (sin piel cocido|deshebrado)|queso cottage|trucha fresca|cuete de res|milanesa de res)/,
  aoa_bajo: /^(arrachera de res|barbacoa$|bonito$|filete de puerco|lomo de cerdo$|molida de (cerdo|sirloin)|molida especial|muslo de pollo (crudo|con piel)|pampano$|pavo$|pechuga de pollo con piel|pescado blanco$|pulpa de (cerdo|ternera)|salmon (cocido|fresco)|sirloin$|ternera en canal|trucha$|queso (oaxaca|panela)|jamon de pavo|tofu|cuete de ternera|carne de pato)/,
  aoa_moderado: /^(bistec de bola|carne molida$|filete de salmon|huevo (blanco cocido|cocido|entero fresco|fresco|pochado|rojo cocido)$|pierna de pollo|queso (blanco|mozzarella)|requesen|salmon en aceite|sardinas|sierra$|sierra fileteada)/,
  aoa_alto: /^(huevo (frito|revuelto)|queso (asadero|chihuahua|cheddar|suizo)|pollo rostizado|molida popular de res|maciza de cerdo)/,
  leche_descremada: /^(leche descremada$|leche light extra|yoghurt (bajo en grasa|light$|danone|triple o$|activia))/,
  grasas_sin_proteina: /^(aceite (comestible|de (aguacate|canola|girasol|maiz|oliva|olivo|soya|ajonjoli|cacahuate))$|aceite de girasol 70%|aceituna (verde|negra)|aguacate (hass|verde|california|mediano)|crema (agria|natural|ligera|baja en grasa)|margarina( baja en grasa)?$|nuez de brasil|queso crema|coco fresco)/,
};

// Nombres con acentos y espacios que el OCR del libro perdió (solo los de uso común).
const CORRECCIONES: [RegExp, string][] = [
  [/rabano crudorebanado/i, "Rábano crudo rebanado"], [/\bplatano\b/i, "Plátano"], [/\brabano\b/i, "Rábano"], [/\bbrecoli\b/i, "Brócoli"], [/champi[nñ][oóé]n/i, "Champiñón"], [/cocidal\b/i, "cocida"], [/perlacocida/i, "perla cocida"],
  [/\bsalmon\b/i, "Salmón"], [/\bjamon\b/i, "Jamón"], [/\bmaiz\b/i, "maíz"], [/\bpure\b/i, "Puré"], [/\bajonjoli\b/i, "ajonjolí"], [/\bmelon\b/i, "Melón"],
  [/\barandano\b/i, "Arándano"], [/\bpampano\b/i, "Pámpano"], [/\bsandia\b/i, "Sandía"], [/\brequesen\b/i, "Requesén"], [/\bmacarron\b/i, "Macarrón"],
  [/\bazucar\b/i, "azúcar"], [/\btallarin\b/i, "Tallarín"], [/\bcamaron\b/i, "Camarón"], [/\batun\b/i, "Atún"], [/\bdurazno\b/i, "Durazno"], [/yoghurt/i, "Yogur"],
];
const pulir = (n: string) => {
  let t = n.replace(/[®©™]/g, "").replace(/\s+/g, " ").trim();
  for (const [re, b] of CORRECCIONES) t = t.replace(re, b);
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const parentesisRaros = (t: string) => (t.match(/\(/g)?.length ?? 0) !== (t.match(/\)/g)?.length ?? 0);
// Nombres con palabras pegadas o letras raras que dejó el OCR.
const PALABRAS_BUENAS = /\b(descremad[oa]s?|deshebrad[oa]|deshidratad[oa]|enlatad[oa]s?|entera|entero|enchilad[oa]|encurtid[oa]s?|concentrad[oa]|congelad[oa]s?|condensad[oa]|consome|sinhueso)\b/g;
const NOMBRE_DUDOSO = /\d|[^A-Za-zÁÉÍÓÚáéíóúÑñÜü ,.()'%-]|\b(de|con|sin|en)[a-z]{5,}\b|[a-z]{15,}/i;

// Catálogo utilizable: la porción del libro debe quedar cerca del aporte de un equivalente de su subgrupo.
export const CATALOGO: Alimento[] = (alimentosJson as { grupo: string; alimento: string; cantidad: number; unidad: string; kcal: number; prot: number; lip: number; hc: number }[])
  .map((a, id) => ({ id, grupo: a.grupo as SubgrupoId, alimento: a.alimento, cantidad: a.cantidad, unidad: a.unidad, kcal: a.kcal, prot: a.prot, lip: a.lip, hc: a.hc, comun: false }))
  .filter((a) => {
    const s = SUBGRUPOS[a.grupo];
    if (!s) return false;
    // El OCR dejó algunos nombres con símbolos o letras repetidas que no son palabras reales: se descartan.
    if (/[\'"`´¿?|\\_*=<>~^]/.test(a.alimento) || /(.)\1\1|ii|uu|jj|hh|qq|ww/i.test(a.alimento)) return false;
    if (a.alimento.length < 3 || a.alimento.length > 60 || !(a.cantidad > 0) || !UNIDADES_OK.test(a.unidad.replace(/\.$/, ""))) return false;
    if (EXCLUIR.test(sinAcentos(a.alimento))) return false;
    return Math.abs(a.kcal - s.kcal) <= Math.max(s.kcal * 0.3, 8);
  })
  .map((a) => {
    const norm = sinAcentos(a.alimento);
    const comun = !!COMUNES[a.grupo]?.test(norm) && !parentesisRaros(norm) && !NOMBRE_DUDOSO.test(norm.replace(/rabano crudorebanado/, "rabano crudo rebanado").replace(PALABRAS_BUENAS, "x"));
    return { ...a, alimento: pulir(a.alimento), comun };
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
// Peso de cada tipo de tiempo de comida por subgrupo: [Desayuno, Comida, Cena, cada Colación].
const PESOS: Partial<Record<SubgrupoId, [number, number, number, number]>> = {
  verduras: [0.2, 0.4, 0.4, 0],
  frutas: [0.35, 0, 0, 0.325],
  cereales_sin_grasa: [0.3, 0.3, 0.2, 0.1],
  leguminosas: [0, 0.6, 0.4, 0],
  aoa_bajo: [0.25, 0.45, 0.3, 0],
  aoa_moderado: [0.1, 0.5, 0.4, 0],
  leche_descremada: [0.5, 0, 0.25, 0.15],
  grasas_sin_proteina: [0.25, 0.4, 0.25, 0.08],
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
// momentos: los tiempos de comida de la dieta, en orden (por ejemplo ["Desayuno", "Colación 1", "Comida"]).
export function huecosPorComida(plan: PlanEquivalentes, momentos: readonly string[]): Hueco[][] {
  const comidas: Hueco[][] = momentos.map(() => []);
  for (const [id, n] of Object.entries(plan) as [SubgrupoId, number][]) {
    const w = PESOS[id] ?? [0.25, 0.25, 0.25, 0.25];
    const tipo = (m: string) => (m === "Desayuno" ? w[0] : m === "Comida" ? w[1] : m === "Cena" ? w[2] : w[3]);
    let pesos = momentos.map(tipo);
    // Si el subgrupo no tiene peso en ninguno de los tiempos elegidos, se reparte parejo entre los tiempos principales.
    if (!pesos.some((x) => x > 0)) pesos = momentos.map((m) => (m.startsWith("Colaci") ? 0 : 1));
    const reparto = repartir(n, pesos);
    reparto.forEach((eq, i) => {
      // Un hueco no pasa de 3 equivalentes: más se divide en dos alimentos.
      let resto = eq;
      while (resto > 0) { const x = Math.min(3, resto); comidas[i].push({ subgrupo: id, equivalentes: x }); resto -= x; }
    });
  }
  // Ningún tiempo de comida queda vacío: si alguno no recibió nada, se le pasa 1 equivalente de otro tiempo.
  momentos.forEach((m, i) => {
    if (comidas[i].length) return;
    const preferidos: SubgrupoId[] = m.startsWith("Colaci") ? ["frutas", "cereales_sin_grasa", "leche_descremada"] : ["verduras", "aoa_bajo", "cereales_sin_grasa"];
    for (const sub of preferidos) {
      let donante: { j: number; k: number } | null = null;
      comidas.forEach((hs, j) => hs.forEach((h, k) => {
        if (j !== i && h.subgrupo === sub && (h.equivalentes > 1 || hs.length > 1) && (!donante || h.equivalentes > comidas[donante.j][donante.k].equivalentes)) donante = { j, k };
      }));
      if (donante) {
        const d = donante as { j: number; k: number };
        const h = comidas[d.j][d.k];
        if (h.equivalentes > 1) h.equivalentes -= 1; else comidas[d.j].splice(d.k, 1);
        comidas[i].push({ subgrupo: sub, equivalentes: 1 });
        return;
      }
    }
  });
  return comidas;
}
