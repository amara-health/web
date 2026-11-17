// Estadísticas agregadas para el supernutriólogo. Todo son conteos y promedios: nunca nombres, teléfonos ni correos de pacientes.
// Privacidad: un grupo con menos de MINIMO personas no se muestra (n = null), porque con pocos casos alguien podría identificarse.
export const MINIMO = 1;

export type Barra = { etiqueta: string; n: number | null }; // n = null: grupo con menos de MINIMO casos
export type Estadisticas = {
  generadoEn: string;
  minimo: number;
  pocos: boolean; // hay menos de MINIMO pacientes: solo se muestran los totales
  totales: { nutriologos: number; pacientes: number; citasConcluidas: number; dietas: number; asistencia: number | null; satisfaccion: number | null; calificadas: number };
  perfil: { edad: Barra[]; genero: Barra[]; estadoCivil: Barra[] };
  salud: { condiciones: Barra[]; imcInicio: Barra[] };
  resultados: { n: number; peso: number | null; imc: number | null; cintura: number | null; cinturaN: number; semanas: number | null };
  dietas: { kcal: number | null; objetivos: Barra[]; tiempos: Barra[]; colaciones: Barra[] };
  citas: { estados: Barra[]; calificaciones: Barra[]; porNutriologo: { nombre: string; concluidas: number; promedio: number | null; calificadas: number }[] };
};

export type FilaCliente = { id: string; nutriologo_id: string; genero: string | null; edad: number | null; estado_civil: string | null; historia: Record<string, unknown> | null };
export type FilaMedida = { cliente_id: string; tipo: string; peso: number | null; imc: number | null; c_cintura: number | null; created_at: string };
export type FilaCita = { nutriologo_id: string; estado: string; satisfaccion: number | null };
export type FilaDieta = { kcal: number | null; objetivo: string | null; alcance: { tiempos?: string[]; colaciones?: number } | null };
export type FilaNutriologo = { id: string; nombre: string | null; apellido: string | null };

const num = (x: unknown): number | null => (x == null || x === "" || !Number.isFinite(Number(x)) ? null : Number(x));
const redondear = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const promedio = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

// Cuenta cada valor y oculta los grupos con menos de MINIMO casos. El orden de "orden" se respeta; si no hay, se ordena de mayor a menor.
function barras(valores: (string | null | undefined)[], orden?: string[]): Barra[] {
  const cuenta = new Map<string, number>();
  for (const v of valores) if (v) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
  const claves = orden ? orden.filter((k) => cuenta.has(k)) : [...cuenta.keys()].sort((a, b) => (cuenta.get(b)! - cuenta.get(a)!) || a.localeCompare(b, "es"));
  return claves.map((k) => ({ etiqueta: k, n: cuenta.get(k)! >= MINIMO ? cuenta.get(k)! : null }));
}

const rangoEdad = (e: number) => (e < 18 ? "Menos de 18" : e < 30 ? "18 a 29" : e < 40 ? "30 a 39" : e < 50 ? "40 a 49" : e < 60 ? "50 a 59" : "60 o más");
const ORDEN_EDAD = ["Menos de 18", "18 a 29", "30 a 39", "40 a 49", "50 a 59", "60 o más"];
// Categorías de la OMS, con su rango de IMC en la etiqueta.
const ORDEN_IMC = ["Bajo peso (menos de 18.5)", "Normal (18.5 a 24.9)", "Sobrepeso (25 a 29.9)", "Obesidad (30 o más)"];
const categoriaImc = (i: number) => ORDEN_IMC[i < 18.5 ? 0 : i < 25 ? 1 : i < 30 ? 2 : 3];
const OBJETIVO_TXT: Record<string, string> = { bajar: "Bajar de peso", mantener: "Mantener", subir: "Subir de peso", otro: "Otro" };

export function calcularEstadisticas(d: { nutriologos: FilaNutriologo[]; clientes: FilaCliente[]; medidas: FilaMedida[]; citas: FilaCita[]; dietas: FilaDieta[] }): Estadisticas {
  const { nutriologos, clientes, medidas, citas, dietas } = d;
  const concluidas = citas.filter((c) => c.estado === "concluida");
  const canceladas = citas.filter((c) => c.estado === "cancelada");
  const calif = concluidas.map((c) => c.satisfaccion).filter((x): x is number => x != null);
  const pocos = clientes.length < MINIMO;

  // Cambio entre la medición de inicio y la más reciente, por paciente.
  const porCliente = new Map<string, FilaMedida[]>();
  for (const m of medidas) porCliente.set(m.cliente_id, [...(porCliente.get(m.cliente_id) ?? []), m]);
  const cambios = { peso: [] as number[], imc: [] as number[], cintura: [] as number[], semanas: [] as number[] };
  const imcInicio: string[] = [];
  for (const ms of porCliente.values()) {
    const ini = ms.find((m) => m.tipo === "inicio");
    const act = ms.filter((m) => m.tipo === "actual").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const i0 = num(ini?.imc);
    if (i0 != null) imcInicio.push(categoriaImc(i0));
    if (!ini || !act) continue;
    const dif = (a: unknown, b: unknown) => (num(a) != null && num(b) != null ? num(b)! - num(a)! : null);
    const p = dif(ini.peso, act.peso), i = dif(ini.imc, act.imc), c = dif(ini.c_cintura, act.c_cintura);
    if (p != null) cambios.peso.push(p);
    if (i != null) cambios.imc.push(i);
    if (c != null) cambios.cintura.push(c);
    cambios.semanas.push((new Date(act.created_at).getTime() - new Date(ini.created_at).getTime()) / (7 * 864e5));
  }
  const conMinimo = (v: number[], dec = 1) => (v.length >= MINIMO ? redondear(promedio(v)!, dec) : null);

  const nombreDe = new Map(nutriologos.map((n) => [n.id, `${n.nombre ?? ""} ${n.apellido ?? ""}`.trim() || "Sin nombre"]));
  const porNutri = nutriologos.map((n) => {
    const suyas = concluidas.filter((c) => c.nutriologo_id === n.id);
    const v = suyas.map((c) => c.satisfaccion).filter((x): x is number => x != null);
    return { nombre: nombreDe.get(n.id)!, concluidas: suyas.length, promedio: conMinimo(v, 2), calificadas: v.length };
  }).sort((a, b) => b.concluidas - a.concluidas);

  const hist = (c: FilaCliente) => c.historia ?? {};
  const condiciones = clientes.flatMap((c) => (Array.isArray(hist(c).condiciones) ? (hist(c).condiciones as unknown[]).filter((x): x is string => typeof x === "string") : []));
  const alcances = dietas.map((x) => x.alcance).filter((a): a is NonNullable<FilaDieta["alcance"]> => !!a);

  return {
    generadoEn: new Date().toISOString(),
    minimo: MINIMO,
    pocos,
    totales: {
      nutriologos: nutriologos.length,
      pacientes: clientes.length,
      citasConcluidas: concluidas.length,
      dietas: dietas.length,
      asistencia: concluidas.length + canceladas.length >= MINIMO ? redondear((concluidas.length / (concluidas.length + canceladas.length)) * 100, 0) : null,
      satisfaccion: conMinimo(calif, 2),
      calificadas: calif.length,
    },
    perfil: {
      edad: pocos ? [] : barras(clientes.map((c) => (c.edad != null ? rangoEdad(c.edad) : null)), ORDEN_EDAD),
      genero: pocos ? [] : barras(clientes.map((c) => c.genero)),
      estadoCivil: pocos ? [] : barras(clientes.map((c) => c.estado_civil)),
    },
    salud: {
      condiciones: pocos ? [] : barras(condiciones).slice(0, 10),
      imcInicio: pocos ? [] : barras(imcInicio, ORDEN_IMC),
    },
    resultados: {
      n: cambios.peso.length,
      peso: conMinimo(cambios.peso),
      imc: conMinimo(cambios.imc),
      cintura: conMinimo(cambios.cintura),
      cinturaN: cambios.cintura.length,
      semanas: conMinimo(cambios.semanas),
    },
    dietas: {
      kcal: conMinimo(dietas.map((x) => num(x.kcal)).filter((x): x is number => x != null), 0),
      objetivos: barras(dietas.map((x) => (x.objetivo ? OBJETIVO_TXT[x.objetivo] ?? x.objetivo : null))),
      tiempos: barras(alcances.flatMap((a) => (a.tiempos ?? []).filter((t) => ["Desayuno", "Comida", "Cena"].includes(t))), ["Desayuno", "Comida", "Cena"]),
      colaciones: barras(alcances.map((a) => (a.colaciones != null ? `${a.colaciones} ${a.colaciones === 1 ? "colación" : "colaciones"}` : null)), ["0 colaciones", "1 colación", "2 colaciones", "3 colaciones"]),
    },
    citas: {
      estados: barras(citas.map((c) => ({ programada: "Programadas", en_proceso: "En proceso", concluida: "Concluidas", cancelada: "Canceladas" } as Record<string, string>)[c.estado]), ["Programadas", "En proceso", "Concluidas", "Canceladas"]),
      calificaciones: barras(calif.map((n) => `${n} ${n === 1 ? "estrella" : "estrellas"}`), ["5 estrellas", "4 estrellas", "3 estrellas", "2 estrellas", "1 estrella"]),
      porNutriologo: porNutri,
    },
  };
}
