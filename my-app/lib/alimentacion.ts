// Tipo de alimentación del paciente: decide qué alimentos del catálogo SMAE se le pueden ofrecer.
// El filtro se aplica en el servidor ANTES de llegar a la IA, así que no depende de que ella obedezca una instrucción.
export type TipoAlimentacion = "omnivora" | "vegetariana" | "vegana";
export const TIPOS_ALIMENTACION: readonly TipoAlimentacion[] = ["omnivora", "vegetariana", "vegana"];

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Carnes, aves, pescados y derivados que también aparecen fuera del grupo de origen animal (patés, chorizo de pavo, caldos...).
const CARNE = /pollo|pavo|cerdo|puerco|\bres\b|pescado|ternera|carne|atun|salmon|camaron|marisco|jamon|chorizo|tocino|pate\b|chilorio|mantoca|manteca de|higado|pato\b|gelatina|grenetina|caldo|consome|concentrado de/;
const VEGETARIANO_ANIMAL = /huevo|clara|queso|requeson|cottage|tofu|soya|panela|oaxaca/;
const VEGANO_ANIMAL = /tofu|queso de soya/;
const VEGANO_EXCEPCIONES = /pera mantequilla|de soya|de coco|de almendra|vegetal/;
const VEGANO_PROHIBIDO = /leche|queso|crema|mantequilla|manteca|yogur|yoghurt|requeson|huevo|clara de|jamon|gelatina|grenetina|miel|cajeta|helado|jocoque|\bnata\b|lacteo|suero/;

// grupo: id del subgrupo SMAE (por ejemplo "aoa_bajo", "leche_entera", "verduras"); alimento: nombre en el catálogo.
export function esCompatible(grupo: string, alimento: string, tipo: TipoAlimentacion): boolean {
  if (tipo === "omnivora") return true;
  const n = sinAcentos(alimento);
  const origenAnimal = grupo.startsWith("aoa");
  if (CARNE.test(n)) return false;
  if (tipo === "vegetariana") return !origenAnimal || VEGETARIANO_ANIMAL.test(n);
  // Vegana: nada de carne, pescado, huevo, lácteos ni miel. Del grupo de origen animal solo tofu y queso de soya.
  if (grupo.startsWith("leche_")) return false;
  if (origenAnimal) return VEGANO_ANIMAL.test(n);
  if (VEGANO_EXCEPCIONES.test(n)) return true;
  return !VEGANO_PROHIBIDO.test(n);
}
