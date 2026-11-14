"use client";

import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { SubgrupoId } from "@/lib/smae";
import { createClient } from "@/lib/supabase/client";
import QrCobro from "@/components/QrCobro";
import { CAMPOS_MEDIDAS, COLUMNAS_MEDIDAS, COLUMNAS_OBLIGATORIAS, construirMetricas, leerMedidas, type Medidas } from "@/lib/medidas";
import { CamposMedidas } from "@/components/CamposMedidas";
import Ventana from "@/components/Ventana";
import { Donas, TablaDatos, BotonOjo } from "@/components/Progreso";
import { estructuradosDe } from "@/lib/historia";
import { ALCANCE_COMPLETO, MAX_COLACIONES, TIEMPOS_PRINCIPALES, detalleDe, type DietaGen, type TiempoPrincipal } from "@/lib/dieta";
import { revisarAlergias, type AlertaAlergia } from "@/lib/alergias";
import { descargarDietaPdf } from "@/lib/dietaPdf";
import { ACTIVIDADES, KCAL_MAX, KCAL_MIN, MACROS_POR_OBJETIVO, OBJETIVOS, desglosarKcal, gramosDe, macrosValidos, type ActividadId, type ObjetivoId } from "@/lib/calorias";

// Pasos del proceso de cita. Para agregar uno: súmalo aquí y agrega su bloque en el render.
const PASOS = ["Paciente", "Progreso", "Dieta", "Guardar"] as const;
const METODOS = [["efectivo", "Efectivo"], ["transferencia", "Transferencia"], ["tarjeta", "Tarjeta"]] as const;
const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

type Paciente = { id: string; nombre: string; apellido: string; genero: string; edad: number; motivo_consulta: string; historia: Record<string, unknown> | null };
type CitaFila = { id: string; cliente_id: string; fecha_hora: string; estado: string; monto: number | null; pago_estado: string; pago_metodo: string | null };

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";
const botonPrincipal =
  "rounded-xl bg-emerald-700 px-5 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-50";
const botonSec =
  "rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold transition hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 disabled:opacity-50";

export default function Cita() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-stone-50"><div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" /></div>}>
      <CitaContenido />
    </Suspense>
  );
}

function CitaContenido() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [cita, setCita] = useState<CitaFila | null>(null);
  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [inicio, setInicio] = useState<Medidas | null>(null);
  const [actual, setActual] = useState<Medidas | null>(null);
  const [verDatos, setVerDatos] = useState(false);
  const [verCalculo, setVerCalculo] = useState(false);
  const [verProceso, setVerProceso] = useState(false);
  const [motivoTxt, setMotivoTxt] = useState("");
  const [msgMotivo, setMsgMotivo] = useState("");
  const [msgMedidas, setMsgMedidas] = useState("");
  const [medForm, setMedForm] = useState<Record<string, string>>({});

  const [paso, setPaso] = useState(0);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [linkCobro, setLinkCobro] = useState<string | null>(null);
  const [generando, setGenerando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [generandoPdf, setGenerandoPdf] = useState(false);

  const [objetivo, setObjetivo] = useState<ObjetivoId>("mantener");
  const [actividad, setActividad] = useState<ActividadId>("ligero");
  const [kcalEdit, setKcalEdit] = useState<string | null>(null);
  const [macroEdit, setMacroEdit] = useState<{ p: string; c: string; g: string } | null>(null);
  const [notaDieta, setNotaDieta] = useState("");
  const [observaciones, setObservaciones] = useState(""); // comentarios para "Generar otra dieta"
  const [tiemposSel, setTiemposSel] = useState<TiempoPrincipal[]>(ALCANCE_COMPLETO.tiempos);
  const [colaciones, setColaciones] = useState(ALCANCE_COMPLETO.colaciones);
  const [dietaGen, setDietaGen] = useState<DietaGen | null>(null);
  const [porcionesEditadas, setPorcionesEditadas] = useState(false);
  // El catálogo de alimentos (más de 1,800) se carga solo cuando hay una dieta que editar.
  const [cat, setCat] = useState<typeof import("@/lib/smae") | null>(null);
  useEffect(() => {
    if (dietaGen && !cat) void import("@/lib/smae").then(setCat);
  }, [dietaGen, cat]);
  const [agregando, setAgregando] = useState<{ dia: string; ic: number } | null>(null);
  const [nuevoSub, setNuevoSub] = useState<SubgrupoId | "">("");
  const [nuevoBusca, setNuevoBusca] = useState("");
  const [nuevoId, setNuevoId] = useState("");
  const [nuevoPorcion, setNuevoPorcion] = useState("");
  const [dietaGuardada, setDietaGuardada] = useState<{ fecha: string } | null>(null);

  const cargar = useCallback(async () => {
    const { data: c, error: e1 } = await supabase
      .from("citas")
      .select("id, cliente_id, fecha_hora, estado, monto, pago_estado, pago_metodo")
      .eq("id", id)
      .maybeSingle();
    if (e1 || !c) {
      setErrorCarga("No encontramos esta cita.");
      return setCargando(false);
    }
    const fila = c as CitaFila;
    // Link de cobro del nutriólogo (para mostrarlo como QR en el paso de pago). Si falla, simplemente no se muestra el QR.
    void supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const { data } = await supabase.from("perfiles").select("link_cobro").eq("id", user.id).maybeSingle();
      setLinkCobro(typeof data?.link_cobro === "string" ? data.link_cobro : null);
    });
    const [p, m] = await Promise.all([
      supabase.from("clientes_v").select("id, nombre, apellido, genero, edad, motivo_consulta, historia").eq("id", fila.cliente_id).maybeSingle(),
      supabase.from("medidas").select(`tipo, ${COLUMNAS_MEDIDAS}`).eq("cliente_id", fila.cliente_id).order("created_at", { ascending: false }),
    ]);
    if (p.error || m.error || !p.data) {
      setErrorCarga("No pudimos cargar al paciente. Recarga la página.");
      return setCargando(false);
    }
    const filas = (m.data ?? []) as unknown as Medidas[];
    setInicio(filas.find((x) => x.tipo === "inicio") ?? null);
    setActual(filas.find((x) => x.tipo === "actual") ?? null);
    const baseCarga = filas.find((x) => x.tipo === "actual") ?? filas.find((x) => x.tipo === "inicio") ?? null;
    setMedForm(Object.fromEntries(CAMPOS_MEDIDAS.map(([k]) => [k, baseCarga?.[k] == null ? "" : String(baseCarga[k])])));
    setPaciente(p.data as Paciente);
    setMotivoTxt((p.data as Paciente).motivo_consulta ?? "");
    // Al abrir una cita aún no iniciada, pasa a "en proceso".
    if (fila.estado === "programada") {
      const { error } = await supabase.from("citas").update({ estado: "en_proceso" }).eq("id", id);
      if (error?.code === "23505") {
        // Solo se permite una cita en proceso a la vez.
        const { data: otra } = await supabase.from("citas").select("clientes(nombre, apellido)").eq("estado", "en_proceso").neq("id", id).limit(1).maybeSingle();
        const cl = (otra as unknown as { clientes: { nombre: string; apellido: string } | null } | null)?.clientes;
        setErrorCarga(`Ya tienes una cita en proceso${cl ? ` con ${`${cl.nombre} ${cl.apellido}`.trim()}` : ""}. Concluye esa cita antes de iniciar otra.`);
        return setCargando(false);
      }
      if (!error) fila.estado = "en_proceso";
    }
    setCita(fila);
    setCargando(false);
  }, [supabase, id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // ───── Edición de la dieta generada ─────
  function editarComida(dia: string, iComida: number, f: (c: DietaGen["dias"][string][number]) => DietaGen["dias"][string][number]) {
    setPorcionesEditadas(true);
    setDietaGen((d) => {
      if (!d) return d;
      const comidas = d.dias[dia].map((c, ci) => (ci === iComida ? f(c) : c));
      return { ...d, dias: { ...d.dias, [dia]: comidas } };
    });
  }
  const conDetalle = (c: DietaGen["dias"][string][number], grupos: typeof c.grupos) => ({ ...c, grupos, detalle: detalleDe({ nombre: c.nombre, grupos }) });
  const cambiarItem = (dia: string, ic: number, ig: number, ii: number, campo: "porcion", valor: string) =>
    editarComida(dia, ic, (c) => conDetalle(c, c.grupos.map((g, gi) => (gi !== ig ? g : { ...g, items: g.items.map((it, k) => (k === ii ? { ...it, [campo]: valor } : it)) }))));
  const tituloGrupo = (sub: string, eq: number) => `${cat?.SUBGRUPOS[sub as SubgrupoId]?.nombre ?? sub} · ${eq} ${eq === 1 ? "equivalente" : "equivalentes"}`;
  // Cambia el ingrediente por otro del mismo subgrupo; la cantidad se recalcula con los mismos equivalentes.
  function cambiarAlimento(dia: string, ic: number, ig: number, ii: number, idAlimento: number) {
    const a = cat?.ALIMENTO_POR_ID.get(idAlimento);
    if (!a) return;
    editarComida(dia, ic, (c) => conDetalle(c, c.grupos.map((g, gi) => (gi !== ig ? g : { ...g, items: g.items.map((it, k) => (k === ii ? { ...it, alimento: a.alimento, porcion: cat!.porcionTxt(a, it.equivalentes ?? 1) } : it)) }))));
  }
  function quitarItem(dia: string, ic: number, ig: number, ii: number) {
    editarComida(dia, ic, (c) =>
      conDetalle(
        c,
        c.grupos.flatMap((g, gi) => {
          if (gi !== ig) return [g];
          const quitado = g.items[ii];
          const items = g.items.filter((_, k) => k !== ii);
          if (!items.length) return [];
          const sub = quitado?.subgrupo;
          const eq = sub ? items.reduce((n, x) => n + (x.equivalentes ?? 0), 0) : 0;
          return [sub && eq > 0 ? { ...g, titulo: tituloGrupo(sub, eq), items } : { ...g, items }];
        })
      )
    );
  }
  function agregarItem(dia: string, ic: number, idAlimento: number, porcion: string) {
    const a = cat?.ALIMENTO_POR_ID.get(idAlimento);
    if (!a) return;
    const nuevo = { alimento: a.alimento, porcion: porcion.trim() || cat!.porcionTxt(a, 1), subgrupo: a.grupo, equivalentes: 1 };
    editarComida(dia, ic, (c) => {
      const ig = c.grupos.findIndex((g) => g.items.some((x) => x.subgrupo === a.grupo));
      if (ig < 0) return conDetalle(c, [...c.grupos, { titulo: tituloGrupo(a.grupo, 1), items: [nuevo] }]);
      return conDetalle(c, c.grupos.map((g, gi) => {
        if (gi !== ig) return g;
        const items = [...g.items, nuevo];
        return { ...g, titulo: tituloGrupo(a.grupo, items.reduce((n, x) => n + (x.equivalentes ?? 0), 0)), items };
      }));
    });
  }
  const cambiarNombre = (dia: string, ic: number, valor: string) =>
    editarComida(dia, ic, (c) => ({ ...c, nombre: valor.trim() ? valor.slice(0, 80) : null, detalle: detalleDe({ nombre: valor.trim() ? valor : null, grupos: c.grupos }) }));

  async function guardarMotivo() {
    if (!paciente) return;
    const motivo = motivoTxt.trim();
    if (!motivo) return setMsgMotivo("Escribe el motivo de consulta.");
    if (motivo === paciente.motivo_consulta) return setMsgMotivo("Aún no has hecho ningún cambio.");
    setGuardando(true);
    setMsgMotivo("");
    const { error: err } = await supabase.from("clientes").update({ motivo_consulta: motivo }).eq("id", paciente.id);
    setGuardando(false);
    if (err) return setMsgMotivo("No se pudo guardar el motivo. Inténtalo de nuevo.");
    setPaciente({ ...paciente, motivo_consulta: motivo });
    setMsgMotivo("Motivo guardado.");
  }

  async function guardarMedidas(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!paciente) return;
    const f = new FormData(e.currentTarget);
    const { fila, error: errMed } = leerMedidas(f);
    if (!fila) return setError(errMed ?? "Revisa los datos capturados.");
    setGuardando(true);
    setError("");
    const { data, error: err } = await supabase.from("medidas").insert({ cliente_id: paciente.id, tipo: inicio ? "actual" : "inicio", cita_id: id, ...fila }).select(`tipo, ${COLUMNAS_MEDIDAS}`).single();
    setGuardando(false);
    if (err || !data) return setError("No se pudo guardar la información. Inténtalo de nuevo.");
    if (inicio) setActual(data as unknown as Medidas);
    else setInicio(data as unknown as Medidas);
    setMsgMotivo("");
    setMsgMedidas("Datos actualizados.");
  }

  // ───── Cálculos derivados ─────
  const base = actual ?? inicio;
  const norm = (v: unknown) => (v == null || v === "" ? "" : Number.isNaN(Number(v)) ? String(v) : String(Number(v)));
  // "Datos actuales": hay cambios cuando lo escrito difiere de lo guardado; se puede avanzar solo si todo está guardado y completo.
  const medCambiado = CAMPOS_MEDIDAS.some(([k]) => norm(medForm[k]) !== norm(base?.[k]));
  const medGuardadoCompleto = COLUMNAS_OBLIGATORIAS.every((k) => norm(base?.[k]) !== ""); // solo peso, talla e IMC son obligatorios
  const metricas = construirMetricas(inicio, actual);
  const desglose = paciente
    ? desglosarKcal({ genero: paciente.genero, edad: paciente.edad, pesoKg: Number(base?.peso), tallaCm: Number(base?.talla), actividad, objetivo })
    : null;
  const kcalSugerida = desglose?.meta ?? null;
  const kcalTxt = kcalEdit ?? (kcalSugerida ? String(kcalSugerida) : "");
  const macroBase = MACROS_POR_OBJETIVO[objetivo];
  const macroTxt = macroEdit ?? { p: String(macroBase.p), c: String(macroBase.c), g: String(macroBase.g) };
  const macrosNum = { p: Number(macroTxt.p), c: Number(macroTxt.c), g: Number(macroTxt.g) };
  const sumaMacros = macrosNum.p + macrosNum.c + macrosNum.g;
  const gramos = Number(kcalTxt) > 0 ? gramosDe(Number(kcalTxt), macrosNum) : null;
  const salud = paciente ? estructuradosDe(paciente.historia) : { condiciones: [], alergias: [], intolerancias: [] };
  const alertas: AlertaAlergia[] = dietaGen
    ? revisarAlergias(dietaGen.dias, [
        ...salud.alergias.map((t) => ({ termino: t, tipo: "Alergia" })),
        ...salud.intolerancias.map((t) => ({ termino: t, tipo: "Intolerancia" })),
      ])
    : [];
  const clavesAlerta = new Set(alertas.map((a) => `${a.dia}|${a.momento}|${a.alimento}`));

  // Resumen corto de la dieta en pantalla para que la IA sepa qué se quiere cambiar.
  function resumenDietaActual() {
    if (!dietaGen) return "";
    return Object.entries(dietaGen.dias)
      .map(([dia, cs]) => `${dia}: ` + cs.map((c) => `${c.momento}${c.nombre ? ` (${c.nombre})` : ""} - ${c.grupos.flatMap((g) => g.items.map((x) => x.alimento)).join(", ")}`).join(" | "))
      .join("\n")
      .slice(0, 3000);
  }

  async function generarDieta(conObservaciones = false) {
    if (!paciente) return;
    const kcal = Number(kcalTxt);
    if (!Number.isInteger(kcal) || kcal < KCAL_MIN || kcal > KCAL_MAX) return setError(`Escribe la meta diaria de calorías (entre ${KCAL_MIN} y ${KCAL_MAX}).`);
    if (!macrosValidos(macrosNum)) return setError("El reparto de macronutrientes debe sumar 100 %, con cada uno entre 5 y 70 %.");
    if (!tiemposSel.length) return setError("Elige al menos un tiempo de comida: Desayuno, Comida o Cena.");
    const obs = conObservaciones ? observaciones.trim() : "";
    const anterior = obs ? resumenDietaActual() : "";
    setGenerando(true);
    setError("");
    setDietaGen(null);
    setAviso("");
    setPorcionesEditadas(false);
    try {
      const res = await fetch("/api/dietas/generar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clienteId: paciente.id, objetivo, actividad, kcal, nota: notaDieta.trim(), macros: macrosNum, alcance: { tiempos: tiemposSel, colaciones }, observaciones: obs, dietaAnterior: anterior }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "No se pudo generar la dieta. Inténtalo de nuevo.");
      setDietaGen(json.dieta as DietaGen);
      setObservaciones("");
      setAviso(typeof json.aviso === "string" ? json.aviso : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo generar la dieta. Inténtalo de nuevo.");
    } finally {
      setGenerando(false);
    }
  }

  async function guardarDieta() {
    if (!dietaGen || !paciente) return;
    if (Object.values(dietaGen.dias).some((cs) => cs.some((c) => c.grupos.some((g) => g.items.some((x) => !x.porcion.trim()))))) {
      return setError("Todas las porciones deben tener un valor. Regresa al paso Dieta para completarlas.");
    }
    setGuardando(true);
    setError("");
    const { error: err } = await supabase.rpc("asignar_dieta", {
      p_cliente_id: paciente.id,
      p_nombre: `Dieta semanal · ${new Date().toLocaleDateString("es-MX")}`,
      p_contenido: { resumen: dietaGen.resumen, dias: dietaGen.dias, totales: dietaGen.totales, meta: dietaGen.meta, alcance: dietaGen.alcance, objetivo, actividad },
      p_cita_id: id, // la cita en la que se asignó; queda en el historial de la dieta
    });
    setGuardando(false);
    if (err) return setError("No se pudo guardar la dieta. Inténtalo de nuevo.");
    setDietaGuardada({ fecha: new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }) });
  }

  async function bajarPdf() {
    if (!dietaGen || !paciente || !dietaGuardada) return;
    setGenerandoPdf(true);
    setError("");
    try {
      await descargarDietaPdf(dietaGen.dias, { cliente: `${paciente.nombre} ${paciente.apellido}`.trim(), fecha: dietaGuardada.fecha, meta: dietaGen.meta });
    } catch {
      setError("No se pudo generar el PDF. Inténtalo de nuevo.");
    } finally {
      setGenerandoPdf(false);
    }
  }

  async function guardarPago(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const monto = Math.round(Number(f.get("monto")) * 100) / 100;
    const metodo = String(f.get("metodo") ?? "");
    if (!(monto > 0)) return setError("Escribe un monto mayor a cero.");
    if (!METODOS.some(([v]) => v === metodo)) return setError("Elige cómo se pagó.");
    setGuardando(true);
    setError("");
    const { error: err } = await supabase.from("citas").update({ monto, pago_metodo: metodo, pago_estado: "pagado", pagada_en: new Date().toISOString() }).eq("id", id);
    setGuardando(false);
    if (err) return setError("No se pudo guardar el pago. Inténtalo de nuevo.");
    setCita((c) => (c ? { ...c, monto, pago_metodo: metodo, pago_estado: "pagado" } : c));
  }

  async function concluir() {
    if (cita?.pago_estado !== "pagado") return setError("Registra el pago de la cita para poder concluirla.");
    setGuardando(true);
    setError("");
    const { error: err } = await supabase.from("citas").update({ estado: "concluida" }).eq("id", id);
    setGuardando(false);
    if (err) return setError("No se pudo concluir la cita. Inténtalo de nuevo.");
    router.push("/HomeNutri");
  }

  if (cargando) {
    return (
      <div role="status" aria-label="Cargando" className="flex min-h-screen items-center justify-center bg-stone-50">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
      </div>
    );
  }
  if (!cita || !paciente) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-stone-50 px-5 font-sans text-stone-900">
        <p>{errorCarga || "No encontramos esta cita."}</p>
        <Link href="/HomeNutri" className={botonSec}>← Volver al inicio</Link>
      </div>
    );
  }
  if (cita.estado === "concluida" || cita.estado === "cancelada") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-stone-50 px-5 text-center font-sans text-stone-900">
        <p>Esta cita ya está {cita.estado === "concluida" ? "concluida" : "cancelada"}.</p>
        <Link href="/HomeNutri" className={botonSec}>← Volver al inicio</Link>
      </div>
    );
  }

  const nombre = `${paciente.nombre} ${paciente.apellido}`.trim();
  const pagada = cita.pago_estado === "pagado";
  const puedeSeguir = paso === 0 || (paso === 1 && medGuardadoCompleto && !medCambiado) || (paso === 2 && !!dietaGen && !generando);

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <p className="text-sm text-stone-500">Cita en proceso</p>
            <h1 className="truncate text-xl font-semibold">{nombre}</h1>
          </div>
          <Link href="/HomeNutri" className={botonSec}>Salir</Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-5 py-8">
        <ol className="flex items-center gap-2" aria-label="Pasos de la cita">
          {PASOS.map((n, i) => (
            <li key={n} className="flex flex-1 items-center gap-2" aria-current={i === paso ? "step" : undefined}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${i < paso ? "bg-emerald-700 text-white" : i === paso ? "bg-emerald-700 text-white ring-4 ring-emerald-50" : "bg-stone-200 text-stone-500"}`}>
                {i < paso ? "✓" : i + 1}
              </span>
              <span className={`hidden text-sm font-semibold sm:inline ${i === paso ? "text-stone-900" : "text-stone-500"}`}>{n}</span>
              {i < PASOS.length - 1 && <span className={`h-0.5 flex-1 rounded ${i < paso ? "bg-emerald-700" : "bg-stone-200"}`} />}
            </li>
          ))}
        </ol>

        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          {/* PASO 1 · Paciente */}
          {paso === 0 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-semibold">Paciente</h2>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-stone-500">Edad</dt><dd className="font-semibold">{paciente.edad} años</dd></div>
                <div><dt className="text-stone-500">Peso</dt><dd className="font-semibold">{base?.peso ? `${base.peso} kg` : "Sin registrar"}</dd></div>
                <div><dt className="text-stone-500">Talla</dt><dd className="font-semibold">{base?.talla ? `${base.talla} cm` : "Sin registrar"}</dd></div>
                <div><dt className="text-stone-500">Alergias</dt><dd className="font-semibold">{salud.alergias.join(", ") || "Ninguna"}</dd></div>
                <div><dt className="text-stone-500">Intolerancias</dt><dd className="font-semibold">{salud.intolerancias.join(", ") || "Ninguna"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-stone-500">Condiciones</dt><dd className="font-semibold">{salud.condiciones.join(", ") || "Ninguna"}</dd></div>
              </dl>
              <div>
                <label htmlFor="motivo" className="mb-1 block text-sm font-medium">Motivo de consulta</label>
                <textarea id="motivo" rows={3} value={motivoTxt} onChange={(e) => { setMotivoTxt(e.target.value); setMsgMotivo(""); }} className={inputClase} />
                <div className="mt-2 flex items-center gap-3">
                  <button type="button" onClick={guardarMotivo} disabled={guardando} className={botonSec}>Guardar motivo</button>
                  {msgMotivo && <span role="status" className="text-sm text-stone-500">{msgMotivo}</span>}
                </div>
              </div>
              <Link href={`/ClientPlan/${paciente.id}`} target="_blank" className="inline-block text-sm font-semibold text-emerald-700 hover:underline">Abrir la ficha completa en otra pestaña</Link>
            </div>
          )}

          {/* PASO 2 · Progreso */}
          {paso === 1 && (
            <div>
              <h2 className="text-2xl font-semibold">Progreso</h2>
              <div className="mt-4 grid gap-8 md:grid-cols-2">
                <div>
                  <h3 className="mb-3 font-semibold">Cambio desde la primera consulta</h3>
                  <Donas metricas={metricas} />
                  <button type="button" onClick={() => setVerDatos(true)} className="mt-3 text-sm font-medium text-emerald-700 hover:underline">Ver tabla de datos</button>
                </div>
                <form onSubmit={guardarMedidas} onChange={() => setMsgMedidas("")}>
                  <h3 className="mb-3 font-semibold">Datos actuales</h3>
                  {!inicio && <p className="mb-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm">Aún no hay datos de inicio: lo que guardes ahora se registrará como datos de inicio.</p>}
                  <CamposMedidas prefijo="m" clase={inputClase} valores={medForm} onCambio={(k, v) => setMedForm((f) => ({ ...f, [k]: v }))} />
                  {msgMedidas && <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">{msgMedidas}</p>}
                  {medCambiado ? (
                    <>
                      <p role="status" className="mt-3 text-sm text-stone-500">Tienes cambios sin guardar. Actualiza la información para continuar.</p>
                      <button type="submit" disabled={guardando} className={`${botonPrincipal} mt-3 w-full`}>{guardando ? "Guardando..." : "Actualizar información"}</button>
                    </>
                  ) : (
                    !medGuardadoCompleto && <p role="status" className="mt-3 rounded-xl bg-orange-500/15 px-4 py-2 text-sm">Completa peso, talla e IMC para continuar a la dieta.</p>
                  )}
                </form>
              </div>
              {verDatos && (
                <>
                  <Ventana titulo="Datos de inicio y actuales" onClose={() => setVerDatos(false)}>
                    <TablaDatos metricas={metricas} />
                  </Ventana>
                  <BotonOjo visible={verDatos} onClick={() => setVerDatos(false)} />
                </>
              )}
            </div>
          )}

          {/* PASO 3 · Dieta */}
          {paso === 2 && (
            <div>
              <h2 className="text-2xl font-semibold">Dieta</h2>
              {generando ? (
                <div role="status" className="py-12 text-center text-stone-500">
                  <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
                  Generando la dieta...
                </div>
              ) : dietaGen ? (
                <>
                  <button type="button" onClick={() => setVerProceso(true)} className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-700/30 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                    Ver el proceso y las fórmulas de esta dieta
                  </button>
                  <p className="mt-3 text-stone-500">{dietaGen.resumen}</p>
                  <p className="mt-1 text-sm text-stone-500">Revisa la dieta: puedes cambiar los ingredientes, eliminarlos, agregar nuevos y ajustar las porciones. Si cambias ingredientes, revisa también el nombre del platillo. Se guarda en el último paso.</p>
                  {aviso && <p role="status" className="mt-3 rounded-xl bg-orange-500/15 px-4 py-3 text-sm">{aviso}</p>}
                  {alertas.length > 0 && (
                    <div role="alert" className="mt-3 rounded-xl bg-red-50 p-4 text-sm text-red-500">
                      <p className="font-semibold">Revisa estos alimentos: podrían contener algo que el paciente no puede comer.</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5">
                        {alertas.map((a, i) => <li key={i}>{a.dia} · {a.momento}: {a.alimento} ({a.motivo})</li>)}
                      </ul>
                      <p className="mt-2">Cambia o elimina esos ingredientes aquí mismo, o usa "Generar otra dieta". La revisión es automática y no detecta todas las variantes: la revisión final es tuya.</p>
                    </div>
                  )}
                  {dietaGen.meta && (
                    <p className="mt-3 text-sm text-stone-500">
                      Meta: {dietaGen.meta.kcal} kcal · P {dietaGen.meta.macros.p} % · C {dietaGen.meta.macros.c} % · G {dietaGen.meta.macros.g} %
                      {porcionesEditadas && dietaGen.totales && " · Los totales por día se calcularon con los equivalentes del SMAE y no se recalculan al editar porciones o ingredientes."}
                    </p>
                  )}
                  <div className="mt-4 space-y-2">
                    {Object.entries(dietaGen.dias).map(([dia, comidas], di) => (
                      <details key={dia} open={di === 0} className="rounded-xl border border-stone-200 p-4">
                        <summary className="cursor-pointer font-semibold">
                          {dia}
                          {dietaGen.totales?.[dia] && (
                            <span className="ml-2 text-sm font-normal text-stone-500">
                              ~{dietaGen.totales[dia].kcal} kcal · P {dietaGen.totales[dia].proteinas} g · C {dietaGen.totales[dia].carbohidratos} g · G {dietaGen.totales[dia].grasas} g
                            </span>
                          )}
                        </summary>
                        <div className="mt-3 space-y-5">
                          {comidas.map((c, ci) => (
                            <div key={c.momento}>
                              <p className="text-sm font-semibold text-emerald-700">{c.momento}</p>
                              <input
                                aria-label={`Nombre del platillo (${dia}, ${c.momento})`}
                                value={c.nombre ?? ""}
                                onChange={(e) => cambiarNombre(dia, ci, e.target.value)}
                                maxLength={80}
                                placeholder="Nombre del platillo (opcional)"
                                className="mt-1 w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 font-semibold hover:border-stone-200 focus:border-emerald-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                              />
                              {c.grupos.map((g, gi) => (
                                <div key={gi} className="mt-2">
                                  {g.titulo && <p className="text-sm italic text-stone-500">{g.titulo}</p>}
                                  <ul className="mt-1 space-y-2">
                                    {g.items.map((it, ii) => (
                                      <li key={ii} className="flex flex-wrap items-center gap-2">
                                        {cat && it.subgrupo ? (
                                          <select
                                            aria-label={`Ingrediente (${dia}, ${c.momento}): ${it.alimento}`}
                                            value={String(cat.CATALOGO.find((a) => a.grupo === it.subgrupo && a.alimento === it.alimento)?.id ?? "actual")}
                                            onChange={(e) => cambiarAlimento(dia, ci, gi, ii, Number(e.target.value))}
                                            className={`min-w-0 flex-1 rounded-lg border px-3 py-1.5 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 ${
                                              clavesAlerta.has(`${dia}|${c.momento}|${it.alimento}`) ? "border-red-500 bg-red-50 font-semibold text-red-500" : "border-stone-200 bg-stone-50"
                                            }`}
                                          >
                                            {!cat.CATALOGO.some((a) => a.grupo === it.subgrupo && a.alimento === it.alimento) && <option value="actual">{it.alimento}</option>}
                                            <optgroup label="Comunes">
                                              {cat.CATALOGO.filter((a) => a.grupo === it.subgrupo && a.comun).map((a) => <option key={a.id} value={a.id}>{a.alimento}</option>)}
                                            </optgroup>
                                            <optgroup label="Otros">
                                              {cat.CATALOGO.filter((a) => a.grupo === it.subgrupo && !a.comun).map((a) => <option key={a.id} value={a.id}>{a.alimento}</option>)}
                                            </optgroup>
                                          </select>
                                        ) : (
                                          <span
                                            className={`min-w-0 flex-1 rounded-lg px-3 py-1.5 text-sm ${
                                              clavesAlerta.has(`${dia}|${c.momento}|${it.alimento}`) ? "bg-red-50 font-semibold text-red-500" : "bg-stone-50"
                                            }`}
                                          >
                                            {it.alimento}
                                          </span>
                                        )}
                                        <input
                                          aria-label={`Porción de ${it.alimento} (${dia}, ${c.momento})`}
                                          value={it.porcion}
                                          onChange={(e) => cambiarItem(dia, ci, gi, ii, "porcion", e.target.value)}
                                          maxLength={40}
                                          className="w-28 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => quitarItem(dia, ci, gi, ii)}
                                          aria-label={`Eliminar ${it.alimento} (${dia}, ${c.momento})`}
                                          className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-sm font-semibold text-red-500 transition hover:border-red-500 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                                        >
                                          ✕
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ))}
                              {agregando?.dia === dia && agregando.ic === ci ? (
                                <div className="mt-3 space-y-2 rounded-xl border border-emerald-700/30 bg-emerald-50 p-3">
                                  <p className="text-sm font-semibold">Agregar ingrediente a {c.momento}</p>
                                  <select aria-label="Grupo del ingrediente nuevo" value={nuevoSub} onChange={(e) => { setNuevoSub(e.target.value as SubgrupoId | ""); setNuevoId(""); setNuevoPorcion(""); }} className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm">
                                    <option value="">Elige un grupo de alimentos</option>
                                    {cat && (Object.keys(cat.SUBGRUPOS) as SubgrupoId[]).filter((g) => cat.CATALOGO.some((a) => a.grupo === g)).map((g) => <option key={g} value={g}>{cat.SUBGRUPOS[g].nombre}</option>)}
                                  </select>
                                  {nuevoSub && cat && (
                                    <>
                                      <input aria-label="Buscar ingrediente" value={nuevoBusca} onChange={(e) => setNuevoBusca(e.target.value)} placeholder="Buscar (por ejemplo: pollo)" className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm" />
                                      <select
                                        aria-label="Ingrediente nuevo"
                                        value={nuevoId}
                                        onChange={(e) => { setNuevoId(e.target.value); const a = cat.ALIMENTO_POR_ID.get(Number(e.target.value)); setNuevoPorcion(a ? cat.porcionTxt(a, 1) : ""); }}
                                        className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm"
                                      >
                                        <option value="">Elige un ingrediente</option>
                                        {cat.CATALOGO.filter((a) => a.grupo === nuevoSub && (!nuevoBusca.trim() || cat.sinAcentos(a.alimento).includes(cat.sinAcentos(nuevoBusca.trim())))).sort((x, y) => Number(y.comun) - Number(x.comun)).slice(0, 150).map((a) => <option key={a.id} value={a.id}>{a.alimento}</option>)}
                                      </select>
                                      <div className="flex items-center gap-2">
                                        <label htmlFor="porcion-nueva" className="text-sm">Porción</label>
                                        <input id="porcion-nueva" value={nuevoPorcion} onChange={(e) => setNuevoPorcion(e.target.value)} maxLength={40} className="w-32 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm" />
                                      </div>
                                    </>
                                  )}
                                  <div className="flex gap-2">
                                    <button type="button" disabled={!nuevoId} onClick={() => { agregarItem(dia, ci, Number(nuevoId), nuevoPorcion); setAgregando(null); }} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">Agregar</button>
                                    <button type="button" onClick={() => setAgregando(null)} className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm font-semibold">Cancelar</button>
                                  </div>
                                </div>
                              ) : (
                                <button type="button" disabled={!cat} onClick={() => { setAgregando({ dia, ic: ci }); setNuevoSub(""); setNuevoBusca(""); setNuevoId(""); setNuevoPorcion(""); }} className="mt-2 text-sm font-semibold text-emerald-700 hover:underline disabled:opacity-50">
                                  + Agregar ingrediente
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                  <div className="mt-5">
                    <label htmlFor="observaciones" className="mb-1 block text-sm font-medium">Observaciones para la nueva dieta (opcional)</label>
                    <textarea id="observaciones" rows={3} maxLength={500} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Por ejemplo: demasiado pollo, cambia el desayuno del lunes, menos platillos con arroz." className={inputClase} />
                    <p className="mt-1 text-xs text-stone-500">Solo se usan al pulsar "Generar otra dieta". La IA recibe un resumen de esta dieta para entender qué cambiar.</p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => { setObservaciones(""); setDietaGen(null); }} className={botonSec}>Cambiar datos</button>
                    <button type="button" onClick={() => void generarDieta(true)} className={botonSec}>Generar otra dieta</button>
                  </div>
                </>
              ) : (
                <form onSubmit={(e) => { e.preventDefault(); void generarDieta(); }} className="mt-3 space-y-4">
                  <p className="text-stone-500">Indica el objetivo y la actividad del paciente. Con estos datos y su ficha se genera la dieta de la semana.</p>
                  <div>
                    <label htmlFor="objetivo" className="mb-1 block text-sm font-medium">Objetivo de la dieta</label>
                    <select id="objetivo" value={objetivo} onChange={(e) => { setObjetivo(e.target.value as ObjetivoId); setKcalEdit(null); setMacroEdit(null); }} className={inputClase}>
                      {OBJETIVOS.map((o) => <option key={o.id} value={o.id}>{o.etiqueta}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="actividad" className="mb-1 block text-sm font-medium">Nivel de actividad</label>
                    <select id="actividad" value={actividad} onChange={(e) => { setActividad(e.target.value as ActividadId); setKcalEdit(null); }} className={inputClase}>
                      {ACTIVIDADES.map((a) => <option key={a.id} value={a.id}>{a.etiqueta}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="kcal" className="mb-1 block text-sm font-medium">Meta diaria de calorías (kcal)</label>
                    <input id="kcal" type="number" inputMode="numeric" min={KCAL_MIN} max={KCAL_MAX} step="50" required value={kcalTxt} onChange={(e) => setKcalEdit(e.target.value)} className={inputClase} />
                    <p className="mt-1 text-sm text-stone-500">
                      {kcalSugerida ? "Sugerida con GEB + ETA + GEAF y los datos más recientes del paciente. Ajústala si es necesario (por ejemplo, en embarazo o lactancia)." : "Faltan el peso o la talla del paciente para sugerirla: captura sus medidas en Progreso o escribe la meta."}
                    </p>
                    {kcalEdit !== null && kcalSugerida && (
                      <button type="button" onClick={() => setKcalEdit(null)} className="mt-1 text-sm font-medium text-emerald-700 hover:underline">Usar la sugerida ({kcalSugerida})</button>
                    )}
                  </div>
                  <fieldset>
                    <legend className="mb-1 text-sm font-medium">Reparto de macronutrientes (% de las calorías)</legend>
                    <div className="grid grid-cols-3 gap-3">
                      {([["p", "Proteínas"], ["c", "Carbohidratos"], ["g", "Grasas"]] as const).map(([k, n]) => (
                        <div key={k}>
                          <label htmlFor={`macro-${k}`} className="mb-1 block text-xs font-medium text-stone-500">{n}</label>
                          <input id={`macro-${k}`} type="number" inputMode="numeric" min={5} max={70} value={macroTxt[k]} onChange={(e) => setMacroEdit({ ...macroTxt, [k]: e.target.value })} className={inputClase} />
                          {gramos && <p className="mt-1 text-xs text-stone-500">≈ {gramos[k]} g al día</p>}
                        </div>
                      ))}
                    </div>
                    <p className={`mt-1 text-sm ${sumaMacros === 100 ? "text-stone-500" : "text-red-500"}`}>Suma: {sumaMacros} % {sumaMacros === 100 ? "" : "(debe ser 100 %)"}</p>
                    {macroEdit !== null && (
                      <button type="button" onClick={() => setMacroEdit(null)} className="mt-1 text-sm font-medium text-emerald-700 hover:underline">Usar el reparto sugerido para este objetivo</button>
                    )}
                  </fieldset>
                  <fieldset>
                    <legend className="mb-1 text-sm font-medium">Tiempos de comida</legend>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {TIEMPOS_PRINCIPALES.map((t) => (
                        <label key={t} className="flex cursor-pointer items-center gap-2 text-base">
                          <input
                            type="checkbox"
                            checked={tiemposSel.includes(t)}
                            onChange={(e) => setTiemposSel((prev) => (e.target.checked ? TIEMPOS_PRINCIPALES.filter((x) => x === t || prev.includes(x)) : prev.filter((x) => x !== t)))}
                            className="h-5 w-5 accent-emerald-700"
                          />
                          {t}
                        </label>
                      ))}
                    </div>
                    <p className={`mt-1 text-sm ${tiemposSel.length ? "text-stone-500" : "text-red-500"}`}>Elige al menos uno.</p>
                    <label htmlFor="colaciones" className="mb-1 mt-3 block text-sm font-medium">Número de colaciones</label>
                    <select id="colaciones" value={colaciones} onChange={(e) => setColaciones(Number(e.target.value))} className={`${inputClase} w-28`}>
                      {Array.from({ length: MAX_COLACIONES + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </fieldset>
                  <button type="button" onClick={() => setVerCalculo(true)} className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-emerald-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                    Ver cómo se calcularon estos datos
                  </button>
                  <div>
                    <label htmlFor="notaDieta" className="mb-1 block text-sm font-medium">Indicaciones adicionales (opcional)</label>
                    <textarea id="notaDieta" rows={3} maxLength={500} value={notaDieta} onChange={(e) => setNotaDieta(e.target.value)} placeholder="Por ejemplo: más proteína en la cena, evitar platillos con mucho tiempo de preparación." className={inputClase} />
                    <p className="mt-1 text-sm text-stone-500">No escribas nombre ni datos de contacto del paciente.</p>
                  </div>
                  <button type="submit" className={`${botonPrincipal} w-full`}>Generar dieta</button>
                </form>
              )}
            </div>
          )}

          {/* PASO 4 · Guardar */}
          {paso === 3 && dietaGen && (
            <div className="space-y-5">
              <h2 className="text-2xl font-semibold">Guardar</h2>
              {!dietaGuardada ? (
                <>
                  <p className="text-stone-500">La dieta semanal quedará asignada a {paciente.nombre} y la anterior pasará a "Dietas anteriores".</p>
                  {alertas.length > 0 && (
                    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">Aún hay {alertas.length} {alertas.length === 1 ? "alimento marcado" : "alimentos marcados"} por alergias o intolerancias. Puedes regresar a corregirlos.</p>
                  )}
                  <button onClick={guardarDieta} disabled={guardando} className={`${botonPrincipal} w-full`}>
                    {guardando ? "Guardando..." : alertas.length ? "Guardar de todos modos" : "Guardar dieta"}
                  </button>
                </>
              ) : (
                <>
                  <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">Dieta guardada y asignada a {paciente.nombre}.</p>
                  <button onClick={bajarPdf} disabled={generandoPdf} className={`${botonSec} w-full`}>{generandoPdf ? "Generando PDF..." : "Descargar PDF"}</button>

                  <div className="border-t border-stone-200 pt-5">
                    <h3 className="text-lg font-semibold">Pago de la cita</h3>
                    {pagada ? (
                      <p className="mt-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                        Pagado{cita.monto != null ? ` · ${dinero(cita.monto)}` : ""}{cita.pago_metodo ? ` · ${cita.pago_metodo}` : ""}
                      </p>
                    ) : (
                      <form onSubmit={guardarPago} className="mt-3 space-y-3">
                        <div>
                          <label htmlFor="monto" className="mb-1 block text-sm font-medium">Monto (MXN)</label>
                          <input id="monto" name="monto" type="number" inputMode="decimal" min="0" step="0.01" required className={inputClase} />
                        </div>
                        <div>
                          <label htmlFor="metodo" className="mb-1 block text-sm font-medium">Método de pago</label>
                          <select id="metodo" name="metodo" required defaultValue="" className={inputClase}>
                            <option value="" disabled>Elige una opción</option>
                            {METODOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                          </select>
                        </div>
                        <button type="submit" disabled={guardando} className={`${botonSec} w-full`}>{guardando ? "Guardando..." : "Registrar pago"}</button>
                        <QrCobro link={linkCobro} />
                      </form>
                    )}
                  </div>

                  {!pagada && <p role="status" className="text-center text-sm text-stone-500">Para concluir la cita primero registra el pago.</p>}
                  <button onClick={concluir} disabled={guardando || !pagada} className={`${botonPrincipal} w-full`}>Concluir cita</button>
                </>
              )}
            </div>
          )}

          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
        </section>

        {verProceso && dietaGen && (
          <Ventana titulo="Proceso de esta dieta" onClose={() => setVerProceso(false)} ancho="max-w-3xl">
            <ProcesoDieta dieta={dietaGen} desglose={desglose} actividad={actividad} objetivo={objetivo} />
          </Ventana>
        )}

        {verCalculo && (
          <Ventana titulo="Cómo se calcularon las calorías y los macronutrientes" onClose={() => setVerCalculo(false)} ancho="max-w-2xl">
            <ExplicacionCalculo
              desglose={desglose}
              actividad={actividad}
              objetivo={objetivo}
              kcalMeta={Number(kcalTxt)}
              macros={macrosNum}
            />
          </Ventana>
        )}

        {!dietaGuardada && (
          <div className="flex justify-between gap-3">
            <button onClick={() => { setError(""); setPaso((p) => Math.max(0, p - 1)); }} disabled={paso === 0 || guardando} className={botonSec}>← Anterior</button>
            {paso < PASOS.length - 1 && (
              <button onClick={() => { setError(""); setPaso((p) => p + 1); }} disabled={!puedeSeguir} className={botonPrincipal}>Siguiente →</button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

// Muestra el procedimiento con los datos reales del paciente. Los cálculos los hace el código de la app (no la IA);
// la IA solo elige los alimentos del SMAE a partir de la meta que se confirma.
function ExplicacionCalculo(d: { sinEquivalentes?: boolean; desglose: ReturnType<typeof desglosarKcal>; actividad: ActividadId; objetivo: ObjetivoId; kcalMeta: number; macros: { p: number; c: number; g: number } }) {
  const fila = "rounded-xl bg-stone-50 px-4 py-3 text-sm";
  const mono = "font-mono text-[13px]";
  const x = d.desglose;
  const act = ACTIVIDADES.find((a) => a.id === d.actividad)!;
  const obj = OBJETIVOS.find((o) => o.id === d.objetivo)!;
  const gramos = d.kcalMeta > 0 ? gramosDe(d.kcalMeta, d.macros) : null;
  const editada = x !== null && d.kcalMeta !== x.meta;
  const n = (v: number) => Math.round(v);

  return (
    <div className="space-y-5">
      <p className="text-sm text-stone-500">Estos cálculos los hace el código de la app con datos del paciente; la IA no interviene en ellos. Después, la IA elige alimentos del SMAE (5.ª edición) para completar los equivalentes de cada comida.</p>

      <section>
        <h3 className="mb-2 font-semibold">1. Gasto energético total (GET)</h3>
        {!x ? (
          <p className={fila}>Faltan datos (edad, peso o talla) para calcularlo. Captura las medidas en el paso Progreso o escribe la meta a mano.</p>
        ) : (
          <ol className="space-y-2">
            <li className={fila}>
              <p className="font-semibold">Gasto energético basal (GEB)</p>
              <p className={`mt-1 ${mono}`}>{x.formulaGeb}</p>
              <p className={`mt-1 ${mono}`}>GEB = {n(x.geb)} kcal</p>
              {x.metodoGeb === "mifflin" && <p className="mt-1 text-stone-500">Por ahora se usa Mifflin-St Jeor; las ecuaciones de Valencia (población mexicana) se agregarán cuando se cargue su tabla.</p>}
            </li>
            <li className={fila}>
              <p className="font-semibold">Efecto térmico de los alimentos (ETA)</p>
              <p className={`mt-1 ${mono}`}>ETA = 10 % del GEB = {n(x.geb)} × 0.10 = {n(x.eta)} kcal</p>
            </li>
            <li className={fila}>
              <p className="font-semibold">Gasto energético de la actividad física (GEAF)</p>
              <p className="mt-1 text-stone-500">Actividad elegida: {act.etiqueta}. Va del 10 % (sedentario) al 40 % (pesado) del GEB.</p>
              <p className={`mt-1 ${mono}`}>GEAF = {Math.round(x.geafPct * 100)} % del GEB = {n(x.geb)} × {x.geafPct} = {n(x.geaf)} kcal</p>
            </li>
            <li className={fila}>
              <p className="font-semibold">Suma</p>
              <p className={`mt-1 ${mono}`}>GET = GEB + ETA + GEAF = {n(x.geb)} + {n(x.eta)} + {n(x.geaf)} = {n(x.get)} kcal</p>
            </li>
            <li className={fila}>
              <p className="font-semibold">Ajuste por objetivo: {obj.etiqueta}</p>
              <p className="mt-1">
                {d.objetivo === "bajar" ? "Se restan 500 kcal al GET, sin bajar del GEB ni de 1,200 kcal."
                  : d.objetivo === "subir" ? "Se suman 400 kcal al GET."
                  : "Sin ajuste: la meta es el GET."}
              </p>
              <p className={`mt-1 ${mono}`}>Meta sugerida (redondeada a múltiplos de 50) = {x.meta} kcal</p>
            </li>
          </ol>
        )}
        {editada && <p className="mt-2 rounded-xl bg-orange-500/15 px-4 py-3 text-sm">La meta que escribiste ({d.kcalMeta} kcal) es distinta de la sugerida; la dieta se generará con la tuya.</p>}
      </section>

      <section>
        <h3 className="mb-2 font-semibold">2. Macronutrientes</h3>
        <div className={fila}>
          <p>Cada macronutriente es un porcentaje del GET (por defecto 50 % hidratos de carbono, 30 % lípidos y 20 % proteínas; puedes editarlos). Se pasa a gramos con 4 kcal/g para proteínas e hidratos de carbono y 9 kcal/g para lípidos.</p>
          <p className={`mt-2 ${mono}`}>gramos = (meta × % ÷ 100) ÷ kcal por gramo</p>
          {gramos ? (
            <ul className={`mt-2 space-y-1 ${mono}`}>
              <li>Hidratos de carbono: ({d.kcalMeta} × {d.macros.c} ÷ 100) ÷ 4 = {gramos.c} g</li>
              <li>Lípidos: ({d.kcalMeta} × {d.macros.g} ÷ 100) ÷ 9 = {gramos.g} g</li>
              <li>Proteínas: ({d.kcalMeta} × {d.macros.p} ÷ 100) ÷ 4 = {gramos.p} g</li>
            </ul>
          ) : (
            <p className="mt-2 text-stone-500">Escribe la meta de calorías para ver los gramos.</p>
          )}
        </div>
      </section>

      {!d.sinEquivalentes && (
      <section>
        <h3 className="mb-2 font-semibold">3. Equivalentes del SMAE</h3>
        <div className={fila}>
          <p>Con los gramos de cada macronutriente, el código reparte equivalentes por grupo (verduras, frutas, cereales, leguminosas, origen animal, leche y grasas) y los distribuye en las 5 comidas del día. Cada equivalente aporta lo que indica el SMAE; por ejemplo, un equivalente de cereal sin grasa son 70 kcal, 2 g de proteína y 15 g de hidratos de carbono.</p>
          <p className="mt-2">Los totales de cada día se calculan sumando los alimentos elegidos del catálogo del SMAE.</p>
        </div>
      </section>
      )}

      <p className="text-xs text-stone-500">Son estimaciones generales, no sustituyen el criterio clínico del nutriólogo.</p>
    </div>
  );
}

// Proceso completo de una dieta ya generada, para que el nutriólogo valide lo que hizo el código y lo que eligió la IA.
function ProcesoDieta({ dieta, desglose, actividad, objetivo }: { dieta: DietaGen; desglose: ReturnType<typeof desglosarKcal>; actividad: ActividadId; objetivo: ObjetivoId }) {
  const caja = "rounded-xl bg-stone-50 px-4 py-3 text-sm";
  const mono = "font-mono text-[13px]";
  const th = "px-2 py-1.5 text-left text-xs font-semibold text-stone-500";
  const td = "px-2 py-1.5 align-top";
  const meta = dieta.meta;
  const smae = dieta.smae;
  if (!meta) return <p className={caja}>Esta dieta no trae el detalle del cálculo.</p>;
  const g = gramosDe(meta.kcal, meta.macros);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const filas = smae ? Object.values(smae.plan) : [];
  const tot = filas.reduce((t, f) => ({ eq: t.eq + f.equivalentes, kcal: t.kcal + f.kcal * f.equivalentes, p: t.p + f.p * f.equivalentes, l: t.l + f.l * f.equivalentes, hc: t.hc + f.hc * f.equivalentes }), { eq: 0, kcal: 0, p: 0, l: 0, hc: 0 });

  return (
    <div className="space-y-6">
      <p className="text-sm text-stone-500">Así se llegó a esta dieta, paso por paso. El código hizo todos los cálculos; la IA solo eligió alimentos del catálogo del SMAE (5.ª edición) y nombró los platillos. Revisa cada paso para validar el resultado.</p>

      <ExplicacionCalculo sinEquivalentes desglose={desglose} actividad={actividad} objetivo={objetivo} kcalMeta={meta.kcal} macros={meta.macros} />

      {smae && (
        <>
          <section>
            <h3 className="mb-2 font-semibold">3. Equivalentes por día</h3>
            <p className="mb-2 text-sm text-stone-500">Se reparten equivalentes por grupo hasta cubrir los gramos de cada macronutriente. Subtotal = equivalentes × aporte de un equivalente (valores del SMAE).</p>
            <div className="overflow-x-auto rounded-xl border border-stone-200">
              <table className="w-full min-w-[34rem] text-sm">
                <thead className="bg-stone-50"><tr><th className={th}>Grupo</th><th className={th}>Equiv.</th><th className={th}>1 equiv. (kcal · P · L · HC)</th><th className={th}>Subtotal (kcal · P · L · HC)</th></tr></thead>
                <tbody className="divide-y divide-stone-200">
                  {filas.map((f) => (
                    <tr key={f.nombre}>
                      <td className={td}>{f.nombre}</td>
                      <td className={td}>{f.equivalentes}</td>
                      <td className={`${td} ${mono}`}>{f.kcal} · {f.p} · {f.l} · {f.hc}</td>
                      <td className={`${td} ${mono}`}>{f.kcal * f.equivalentes} · {f.p * f.equivalentes} · {f.l * f.equivalentes} · {f.hc * f.equivalentes}</td>
                    </tr>
                  ))}
                  <tr className="bg-emerald-50 font-semibold">
                    <td className={td}>Total del plan</td><td className={td}>{tot.eq}</td><td className={td}></td>
                    <td className={`${td} ${mono}`}>{tot.kcal} · {tot.p} · {tot.l} · {tot.hc}</td>
                  </tr>
                  <tr>
                    <td className={td} colSpan={3}>Meta del paciente</td>
                    <td className={`${td} ${mono}`}>{meta.kcal} · {g.p} · {g.g} · {g.c}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-stone-500">P = proteínas (g), L = lípidos (g), HC = hidratos de carbono (g). Diferencia del plan contra la meta: {tot.kcal - meta.kcal >= 0 ? "+" : ""}{tot.kcal - meta.kcal} kcal ({Math.round(((tot.kcal - meta.kcal) / meta.kcal) * 1000) / 10} %).</p>
          </section>

          <section>
            <h3 className="mb-2 font-semibold">4. Reparto en las comidas</h3>
            <p className="mb-2 text-sm text-stone-500">Cada grupo se reparte entre las 5 comidas con pesos fijos (por ejemplo, las verduras van sobre todo en la comida y la cena; las frutas, en el desayuno y las colaciones).</p>
            <ul className="space-y-1.5 text-sm">
              {smae.comidas.map((c) => (
                <li key={c.momento} className={caja}>
                  <span className="font-semibold">{c.momento}:</span>{" "}
                  {c.huecos.length ? c.huecos.map((h) => `${h.subgrupoNombre} × ${h.equivalentes}`).join(" · ") : "sin equivalentes"}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="mb-2 font-semibold">5. Qué eligió la IA y cómo se calcula cada alimento</h3>
            <p className="mb-2 text-sm text-stone-500">Para cada hueco, la IA elige un alimento del subgrupo. La porción es la del SMAE para 1 equivalente multiplicada por los equivalentes del hueco, y las kcal y macros son las reales del alimento según el libro. Cada día se ofrecen alimentos distintos.</p>
            <div className="space-y-2">
              {Object.entries(smae.dias).map(([dia, comidas]) => (
                <details key={dia} className="rounded-xl border border-stone-200 p-3">
                  <summary className="cursor-pointer text-sm font-semibold">{dia}</summary>
                  <div className="mt-2 space-y-3 overflow-x-auto">
                    {Object.entries(comidas).map(([momento, items]) => (
                      <div key={momento}>
                        <p className="text-xs font-semibold text-emerald-700">{momento}</p>
                        <table className="mt-1 w-full min-w-[34rem] text-xs">
                          <tbody className="divide-y divide-stone-100">
                            {items.map((it, i) => (
                              <tr key={i}>
                                <td className="py-1 pr-2">{it.alimento}</td>
                                <td className="py-1 pr-2 text-stone-500">{it.subgrupoNombre} × {it.equivalentes}</td>
                                <td className="py-1 pr-2">{it.porcion}</td>
                                <td className={`py-1 ${mono}`}>{it.kcal} kcal · P {it.prot} · L {it.lip} · HC {it.hc}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          </section>
        </>
      )}

      {dieta.totales && (
        <section>
          <h3 className="mb-2 font-semibold">{smae ? "6" : "3"}. Verificación contra la meta</h3>
          <p className="mb-2 text-sm text-stone-500">Se suman los alimentos elegidos de cada día y se compara con la meta de {meta.kcal} kcal. Los % de macros se calculan así: P y HC = gramos × 4 ÷ kcal; L = gramos × 9 ÷ kcal. Meta: P {meta.macros.p} % · HC {meta.macros.c} % · L {meta.macros.g} %.</p>
          <div className="overflow-x-auto rounded-xl border border-stone-200">
            <table className="w-full min-w-[34rem] text-sm">
              <thead className="bg-stone-50"><tr><th className={th}>Día</th><th className={th}>kcal</th><th className={th}>Diferencia</th><th className={th}>P (g · %)</th><th className={th}>HC (g · %)</th><th className={th}>L (g · %)</th></tr></thead>
              <tbody className="divide-y divide-stone-200">
                {Object.entries(dieta.totales).map(([dia, t]) => {
                  const dif = ((t.kcal - meta.kcal) / meta.kcal) * 100;
                  const pct = (g: number, k: number) => (t.kcal > 0 ? Math.round(((g * k) / t.kcal) * 100) : 0);
                  return (
                    <tr key={dia}>
                      <td className={td}>{dia}</td>
                      <td className={td}>{t.kcal}</td>
                      <td className={`${td} font-semibold ${Math.abs(dif) > 5 ? "text-red-500" : "text-emerald-700"}`}>{dif >= 0 ? "+" : ""}{r1(dif)} %</td>
                      <td className={td}>{t.proteinas} · {pct(t.proteinas, 4)} %</td>
                      <td className={td}>{t.carbohidratos} · {pct(t.carbohidratos, 4)} %</td>
                      <td className={td}>{t.grasas} · {pct(t.grasas, 9)} %</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-stone-500">En rojo: el día se aleja más de 5 % de la meta. Los totales no se recalculan si cambias porciones.</p>
        </section>
      )}

      <p className="text-xs text-stone-500">Son estimaciones generales basadas en el SMAE; no sustituyen el criterio clínico del nutriólogo.</p>
    </div>
  );
}
