// Estructura de la dieta semanal. La usan la ruta de Gemini, la pantalla del nutriólogo, el PDF y la vista del paciente.
// Formato: una dieta = días -> comidas; cada comida tiene (opcionalmente) un nombre de platillo y grupos de alimentos con porción.
export const DIAS_DIETA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const MOMENTOS_DIETA = ["Desayuno", "Colación 1", "Comida", "Colación 2 (Pre-entreno)", "Cena"];
export const MOMENTOS_CON_PLATILLO = ["Desayuno", "Comida", "Cena"]; // las colaciones también llevan nombre, pero lo arma el código // llevan nombre de platillo (y, a futuro, imagen)
export const MEDIDAS_TXT = "Tza 250 ml, cda 15 gr, cdita 5 gr";

export type ItemDieta = { alimento: string; porcion: string };
export type GrupoDieta = { titulo: string | null; items: ItemDieta[] };
export type ComidaDieta = {
  momento: string;
  nombre: string | null; // nombre del platillo (solo desayuno y comida)
  imagen: string | null; // reservado: ruta de la imagen del platillo cuando se agregue esa función
  grupos: GrupoDieta[];
  detalle: string; // texto plano de la comida; lo siguen usando las vistas que solo leen texto
};
// Totales por día: se calculan con los alimentos y equivalentes del SMAE al generar; no se recalculan al editar porciones.
export type Totales = { kcal: number; proteinas: number; carbohidratos: number; grasas: number };
export type MetaDieta = { kcal: number; macros: { p: number; c: number; g: number } };
// Detalle del cálculo con el SMAE, para que el nutriólogo valide el proceso: qué equivalentes se usaron y qué aporta cada alimento elegido.
export type ItemSmae = { subgrupo: string; subgrupoNombre: string; alimento: string; porcion: string; equivalentes: number; kcal: number; prot: number; lip: number; hc: number };
export type SmaeInfo = {
  plan: Record<string, { nombre: string; equivalentes: number; kcal: number; p: number; l: number; hc: number }>; // por subgrupo: equivalentes al día y aporte de UN equivalente
  comidas: { momento: string; huecos: { subgrupoNombre: string; equivalentes: number }[] }[];
  dias: Record<string, Record<string, ItemSmae[]>>; // día -> comida -> alimentos elegidos
};
export type DietaGen = { nombre: string; resumen: string; dias: Record<string, ComidaDieta[]>; totales?: Record<string, Totales>; meta?: MetaDieta; smae?: SmaeInfo };

// "4 pzas" + "pan de caja" -> "4 pzas de pan de caja"; "al gusto" + "Sal" -> "Sal al gusto".
export const lineaItem = (it: ItemDieta) => (/^al gusto/i.test(it.porcion.trim()) ? `${it.alimento} ${it.porcion.trim()}` : `${it.porcion.trim() || "—"} de ${it.alimento}`);

export function detalleDe(c: { nombre: string | null; grupos: GrupoDieta[] }): string {
  const cuerpo = c.grupos.map((g) => `${g.titulo ? `${g.titulo}: ` : ""}${g.items.map(lineaItem).join(", ")}`).join(" · ");
  return c.nombre ? `${c.nombre} — ${cuerpo}` : cuerpo;
}
