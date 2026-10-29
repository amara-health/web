// Campos del formulario antropométrico y dietético: [columna en la tabla medidas, etiqueta, unidad].
export const CAMPOS_MEDIDAS: [string, string, string][] = [
  ["circ_muneca", "Circunferencia de muñeca", "cm"], ["complexion", "Complexión", ""], ["talla", "Talla", "cm"],
  ["c_cintura", "C. cintura", "cm"], ["c_cadera", "C. cadera", "cm"], ["c_abdomen", "C. abdomen", "cm"], ["c_pierna", "C. pierna", "cm"],
  ["c_pantorrilla", "C. pantorrilla", "cm"], ["cmb", "CMB", "cm"], ["pct", "PCT", "mm"], ["pcb", "PCB", "mm"], ["pcse", "PCSE", "mm"],
  ["pcsi", "PCSI", "mm"], ["grasa_pct", "Grasa", "%"], ["agua_pct", "Agua", "%"], ["peso", "Peso", "kg"], ["imc", "IMC", ""],
  ["masa_muscular_kg", "M. muscular", "kg"], ["masa_muscular_pct", "M. muscular", "%"], ["grasa_kg", "Grasa", "kg"],
];

export const COLUMNAS_MEDIDAS = CAMPOS_MEDIDAS.map(([k]) => k).join(", ");

export type Medidas = { tipo: string; [columna: string]: number | string | null };
export type Metrica = { n: string; u: string; ini: number; act: number; mejor: "baja" | "sube" };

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
    if (i == null || a == null || Number(i) === 0) return [];
    return [{ n, u, ini: Number(i), act: Number(a), mejor }];
  });
}