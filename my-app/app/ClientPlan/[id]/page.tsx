"use client";

import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Ventana from "@/components/Ventana";
import { Donas, TablaDatos, BotonOjo } from "@/components/Progreso";
import { CAMPOS_MEDIDAS, COLUMNAS_MEDIDAS, construirMetricas, type Medidas } from "@/lib/medidas";
import { GENEROS, ESTADOS_CIVILES } from "@/lib/historia";
import { detalleDe, type ComidaDieta, type DietaGen } from "@/lib/dieta";
import { estructuradosDe } from "@/lib/historia";
import { revisarAlergias, type AlertaAlergia } from "@/lib/alergias";
import { BloqueSalud } from "@/components/CamposSalud";
import { seccionesDe, type Ficha } from "@/lib/ficha";
import { descargarDietaPdf } from "@/lib/dietaPdf";
import { ACTIVIDADES, KCAL_MAX, KCAL_MIN, MACROS_POR_OBJETIVO, OBJETIVOS, calcularKcal, gramosDe, macrosValidos, type ActividadId, type ObjetivoId } from "@/lib/calorias";

type Modal = null | "info" | "historia" | "cita" | "dieta" | "asignada" | "progreso";
type Cliente = {
  id: string; nombre: string; apellido: string; correo: string; telefono: string; fecha_nacimiento: string;
  genero: string; estado_civil: string; motivo_consulta: string; estatus: string; edad: number; colonia: string; municipio: string; codigo_postal: string; historia: Record<string, unknown> | null;
};
type Dieta = { id: string; nombre: string; estado: string; asignada_en: string };



// [columna en clientes, etiqueta, tipo de campo]
const INFO_CAMPOS: [string, string, string][] = [
  ["nombre", "Nombre", "text"],
  ["apellido", "Apellido", "text"],
  ["telefono", "Teléfono", "tel"],
  ["fecha_nacimiento", "Fecha de nacimiento", "date"],
  ["genero", "Género", "select"],
  ["estado_civil", "Estado civil", "select"],
  ["motivo_consulta", "Motivo de consulta", "text"],
];

const OPCIONES_SELECT: Record<string, string[]> = { genero: GENEROS, estado_civil: ESTADOS_CIVILES };

const soloDigitos = (e: React.FormEvent<HTMLInputElement>) => {
  e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "");
};
const fecha = (s: string) => new Date(s).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 disabled:bg-stone-50 disabled:text-stone-500";
const botonPrincipal =
  "rounded-xl bg-emerald-700 px-5 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-50";
const botonSec =
  "rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-semibold transition hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700";

// useParams necesita un límite Suspense en Next 16.
export default function ClientPlan() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-stone-50">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
        </div>
      }
    >
      <ClientPlanContenido />
    </Suspense>
  );
}

function ClientPlanContenido() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [dietas, setDietas] = useState<Dieta[]>([]);
  const [inicio, setInicio] = useState<Medidas | null>(null);
  const [actual, setActual] = useState<Medidas | null>(null);

  const [modal, setModal] = useState<Modal>(null);
  const [aviso, setAviso] = useState("");
  const [errorModal, setErrorModal] = useState("");
  const [msgInfo, setMsgInfo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [dietaGen, setDietaGen] = useState<DietaGen | null>(null);
  const [dietaAsignada, setDietaAsignada] = useState<{ dias: Record<string, ComidaDieta[]>; fecha: string } | null>(null);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  // Datos que el nutriólogo define antes de generar la dieta.
  const [objetivo, setObjetivo] = useState<ObjetivoId>("mantener");
  const [actividad, setActividad] = useState<ActividadId>("ligero");
  const [kcalEdit, setKcalEdit] = useState<string | null>(null); // null = usar la sugerida
  const [notaDieta, setNotaDieta] = useState("");
  const [macroEdit, setMacroEdit] = useState<{ p: string; c: string; g: string } | null>(null); // null = usar el reparto sugerido
  const [porcionesEditadas, setPorcionesEditadas] = useState(false);
  // Salud del cliente (se edita en "Datos del cliente").
  const [saludCond, setSaludCond] = useState<string[]>([]);
  const [saludAlerg, setSaludAlerg] = useState<string[]>([]);
  const [saludIntol, setSaludIntol] = useState<string[]>([]);
  const [cargandoDietas, setCargandoDietas] = useState(false);
  const [verDatos, setVerDatos] = useState(false);
  const [hoy, setHoy] = useState("");

  const cargar = useCallback(async () => {
    const [c, d, m] = await Promise.all([
      supabase
        .from("clientes_v")
        .select("id, nombre, apellido, correo, telefono, fecha_nacimiento, genero, estado_civil, motivo_consulta, estatus, edad, colonia, municipio, codigo_postal, historia")
        .eq("id", id)
        .maybeSingle(),
      supabase.from("dietas").select("id, nombre, estado, asignada_en").eq("cliente_id", id).order("asignada_en", { ascending: false }),
      supabase.from("medidas").select(`tipo, ${COLUMNAS_MEDIDAS}`).eq("cliente_id", id).order("created_at", { ascending: false }),
    ]);
    if (c.error || d.error || m.error) setErrorCarga("No pudimos cargar la información del cliente. Recarga la página.");
    setCliente(c.data as Cliente | null);
    setDietas((d.data ?? []) as Dieta[]);
    const filas = (m.data ?? []) as unknown as Medidas[];
    setInicio(filas.find((x) => x.tipo === "inicio") ?? null);
    setActual(filas.find((x) => x.tipo === "actual") ?? null); // la más reciente (orden descendente)
    setCargando(false);
  }, [supabase, id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    setHoy(new Date().toLocaleDateString("en-CA")); // AAAA-MM-DD en hora local
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(""), 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  function abrir(m: Exclude<Modal, null>) {
    setModal(m);
    setMsgInfo("");
    setErrorModal("");
    setConfirmarBorrado(false);
    setDietaGen(null);
    if (m === "dieta") {
      setKcalEdit(null);
      setMacroEdit(null);
      setNotaDieta("");
        setPorcionesEditadas(false);
    }
    if (m === "info" && cliente) {
      const e = estructuradosDe(cliente.historia);
      setSaludCond(e.condiciones);
      setSaludAlerg(e.alergias);
      setSaludIntol(e.intolerancias);
    }
  }
  const cerrar = () => {
    setModal(null);
    setVerDatos(false);
  };

  async function guardarInfo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!cliente) return;
    const f = new FormData(e.currentTarget);
    const nuevos: Record<string, string> = {};
    for (const [k] of INFO_CAMPOS) nuevos[k] = String(f.get(k) ?? "").trim();
    const antes = estructuradosDe(cliente.historia);
    const saludCambio = JSON.stringify([antes.condiciones, antes.alergias, antes.intolerancias]) !== JSON.stringify([saludCond, saludAlerg, saludIntol]);
    const cambio = saludCambio || INFO_CAMPOS.some(([k]) => nuevos[k] !== String((cliente as unknown as Record<string, unknown>)[k] ?? ""));
    if (!cambio) return setMsgInfo("Aún no has hecho ningún cambio.");
    if (!/^\d{10}$/.test(nuevos.telefono)) return setMsgInfo("El teléfono debe tener 10 dígitos.");
    if (INFO_CAMPOS.some(([k]) => !nuevos[k])) return setMsgInfo("Completa todos los campos.");
    setGuardando(true);
    // Las alergias antiguas (texto libre) se reemplazan por las listas.
    const { alergias_alimentarias: _viejo, ...resto } = (cliente.historia ?? {}) as Record<string, unknown>;
    void _viejo;
    const historia = { ...resto, condiciones: saludCond, alergias: saludAlerg, intolerancias: saludIntol };
    const { error } = await supabase.from("clientes").update({ ...nuevos, historia }).eq("id", id);
    setGuardando(false);
    if (error) return setMsgInfo("No se pudieron guardar los datos. Inténtalo de nuevo.");
    await cargar();
    cerrar();
    setAviso("Datos guardados");
  }

  async function guardarCita(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const dia = String(f.get("fecha"));
    const hora = String(f.get("hora"));
    if (!dia || !hora) return setErrorModal("Selecciona la fecha y la hora.");
    const cuando = new Date(`${dia}T${hora}`);
    if (cuando < new Date()) return setErrorModal("La cita no puede ser en una fecha u hora pasada.");
    setGuardando(true);
    setErrorModal("");
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("citas").insert({ cliente_id: id, nutriologo_id: user?.id, fecha_hora: cuando.toISOString() });
    setGuardando(false);
    if (error) {
      // 23P01 = la base de datos detectó que la cita se traslapa con otra del mismo nutriólogo.
      return setErrorModal(
        error.code === "23P01"
          ? "Ya tienes una cita que se cruza con ese horario. Las citas duran 1 hora; elige otra hora."
          : "No se pudo guardar la cita. Inténtalo de nuevo."
      );
    }
    cerrar();
    setAviso("Cita creada con éxito");
  }

  // Pide a Gemini (desde el servidor) la dieta semanal. No se guarda hasta que el nutriólogo la revisa y confirma.
  async function generarDieta() {
    const kcal = Number(kcalTxt);
    if (!Number.isInteger(kcal) || kcal < KCAL_MIN || kcal > KCAL_MAX) {
      return setErrorModal(`Escribe la meta diaria de calorías (entre ${KCAL_MIN} y ${KCAL_MAX}).`);
    }
    if (!macrosValidos(macrosNum)) {
      return setErrorModal("El reparto de macronutrientes debe sumar 100 %, con cada uno entre 5 y 70 %.");
    }
    setCargandoDietas(true);
    setErrorModal("");
    setDietaGen(null);
    setPorcionesEditadas(false);
    try {
      const res = await fetch("/api/dietas/generar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clienteId: id, objetivo, actividad, kcal, nota: notaDieta.trim(), macros: macrosNum }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "No se pudo generar la dieta. Inténtalo de nuevo.");
      setDietaGen(json.dieta as DietaGen);
    } catch (err) {
      setErrorModal(err instanceof Error ? err.message : "No se pudo generar la dieta. Inténtalo de nuevo.");
    } finally {
      setCargandoDietas(false);
    }
  }

  // El nutriólogo ajusta la porción de un alimento; el texto de la comida se recalcula.
  function cambiarPorcion(dia: string, iComida: number, iGrupo: number, iItem: number, valor: string) {
    setPorcionesEditadas(true);
    setDietaGen((d) => {
      if (!d) return d;
      const comidas = d.dias[dia].map((c, ci) => {
        if (ci !== iComida) return c;
        const grupos = c.grupos.map((g, gi) => (gi !== iGrupo ? g : { ...g, items: g.items.map((it, ii) => (ii === iItem ? { ...it, porcion: valor } : it)) }));
        return { ...c, grupos, detalle: detalleDe({ nombre: c.nombre, grupos }) };
      });
      return { ...d, dias: { ...d.dias, [dia]: comidas } };
    });
  }

  // Corrige el nombre de un alimento (por ejemplo, para quitar uno que el cliente no puede comer).
  function cambiarAlimento(dia: string, iComida: number, iGrupo: number, iItem: number, valor: string) {
    setPorcionesEditadas(true);
    setDietaGen((d) => {
      if (!d) return d;
      const comidas = d.dias[dia].map((c, ci) => {
        if (ci !== iComida) return c;
        const grupos = c.grupos.map((g, gi) => (gi !== iGrupo ? g : { ...g, items: g.items.map((it, ii) => (ii === iItem ? { ...it, alimento: valor } : it)) }));
        return { ...c, grupos, detalle: detalleDe({ nombre: c.nombre, grupos }) };
      });
      return { ...d, dias: { ...d.dias, [dia]: comidas } };
    });
  }

  // Quita un alimento. Si el grupo queda vacío, se quita también; cada comida conserva al menos un alimento.
  function quitarAlimento(dia: string, iComida: number, iGrupo: number, iItem: number) {
    setPorcionesEditadas(true);
    setDietaGen((d) => {
      if (!d) return d;
      const comidas = d.dias[dia].map((c, ci) => {
        if (ci !== iComida) return c;
        if (c.grupos.reduce((n, g) => n + g.items.length, 0) <= 1) return c;
        const grupos = c.grupos
          .map((g, gi) => (gi !== iGrupo ? g : { ...g, items: g.items.filter((_, ii) => ii !== iItem) }))
          .filter((g) => g.items.length > 0);
        return { ...c, grupos, detalle: detalleDe({ nombre: c.nombre, grupos }) };
      });
      return { ...d, dias: { ...d.dias, [dia]: comidas } };
    });
  }

  async function bajarPdf(dias: Record<string, ComidaDieta[]>, fechaTxt: string) {
    if (!cliente) return;
    setGenerandoPdf(true);
    setErrorModal("");
    setErrorCarga("");
    try {
      await descargarDietaPdf(dias, { cliente: `${cliente.nombre} ${cliente.apellido}`.trim(), fecha: fechaTxt });
    } catch {
      const msg = "No se pudo generar el PDF. Inténtalo de nuevo.";
      setErrorModal(msg);
      setErrorCarga(msg);
    } finally {
      setGenerandoPdf(false);
    }
  }

  // Descarga posterior desde la lista de dietas asignadas.
  async function descargarDieta(d: Dieta) {
    setErrorCarga("");
    const { data, error } = await supabase.from("dietas").select("contenido").eq("id", d.id).maybeSingle();
    const dias = (data?.contenido as { dias?: Record<string, ComidaDieta[]> } | null)?.dias;
    if (error || !dias || !Object.keys(dias).length) return setErrorCarga("No se pudo cargar la dieta para descargarla.");
    await bajarPdf(dias, fecha(d.asignada_en));
  }

  async function asignarDieta() {
    if (!dietaGen) return;
    if (Object.values(dietaGen.dias).some((cs) => cs.some((c) => c.grupos.some((g) => g.items.some((x) => !x.porcion.trim()))))) {
      return setErrorModal("Todas las porciones deben tener un valor.");
    }
    setGuardando(true);
    setErrorModal("");
    // La función de la base de datos pasa la dieta actual a "anterior" y guarda la nueva como "actual" en un solo paso.
    const { error } = await supabase.rpc("asignar_dieta", {
      p_cliente_id: id,
      p_nombre: `Dieta semanal · ${new Date().toLocaleDateString("es-MX")}`,
      p_contenido: { resumen: dietaGen.resumen, dias: dietaGen.dias, totales: dietaGen.totales, meta: dietaGen.meta },
    });
    setGuardando(false);
    if (error) return setErrorModal("No se pudo guardar la dieta. Inténtalo de nuevo.");
    await cargar();
    // Se abre un modal con la dieta ya asignada para descargarla en PDF.
    setDietaAsignada({ dias: dietaGen.dias, fecha: new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }) });
    setDietaGen(null);
    setModal("asignada");
  }

  async function actualizarProgreso(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const motivo = String(f.get("motivo_consulta") ?? "").trim();
    if (!motivo) return setErrorModal("Escribe el motivo de consulta.");
    const fila: Record<string, number> = {};
    for (const [k] of CAMPOS_MEDIDAS) fila[k] = Number(f.get(k));
    if (Object.values(fila).some((v) => Number.isNaN(v))) return setErrorModal("Revisa que todos los campos tengan un número válido.");
    setGuardando(true);
    setErrorModal("");
    // El motivo de consulta se actualiza solo si cambió.
    if (motivo !== cliente?.motivo_consulta) {
      const { error: errMotivo } = await supabase.from("clientes").update({ motivo_consulta: motivo }).eq("id", id);
      if (errMotivo) {
        setGuardando(false);
        return setErrorModal("No se pudo guardar el motivo de consulta. Inténtalo de nuevo.");
      }
    }
    // La primera captura son los datos de inicio; las siguientes son registros "actual" nuevos.
    const { error } = await supabase.from("medidas").insert({ cliente_id: id, tipo: inicio ? "actual" : "inicio", ...fila });
    setGuardando(false);
    if (error) return setErrorModal("No se pudo guardar la información. Inténtalo de nuevo.");
    await cargar();
    cerrar();
    setAviso("Información actualizada");
  }

  async function eliminarCliente() {
    setGuardando(true);
    setMsgInfo("");
    try {
      const res = await fetch(`/api/clientes/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      router.push("/HomeNutri");
    } catch {
      setGuardando(false);
      setConfirmarBorrado(false);
      setMsgInfo("No se pudo eliminar al cliente. Inténtalo de nuevo.");
    }
  }

  const metricas = construirMetricas(inicio, actual);
  const base = actual ?? inicio;
  // Meta sugerida con los datos más recientes del cliente; el nutriólogo puede cambiarla.
  const kcalSugerida = cliente
    ? calcularKcal({ genero: cliente.genero, edad: cliente.edad, pesoKg: Number(base?.peso), tallaCm: Number(base?.talla), actividad, objetivo })
    : null;
  const kcalTxt = kcalEdit ?? (kcalSugerida ? String(kcalSugerida) : "");
  const macroBase = MACROS_POR_OBJETIVO[objetivo];
  const macroTxt = macroEdit ?? { p: String(macroBase.p), c: String(macroBase.c), g: String(macroBase.g) };
  const macrosNum = { p: Number(macroTxt.p), c: Number(macroTxt.c), g: Number(macroTxt.g) };
  const sumaMacros = macrosNum.p + macrosNum.c + macrosNum.g;
  const gramos = Number(kcalTxt) > 0 ? gramosDe(Number(kcalTxt), macrosNum) : null;
  const saludCliente = cliente ? estructuradosDe(cliente.historia) : { condiciones: [], alergias: [], intolerancias: [] };
  // La revisión se recalcula en vivo: al corregir o quitar un alimento, la alerta desaparece.
  const alertas: AlertaAlergia[] = dietaGen
    ? revisarAlergias(dietaGen.dias, [
        ...saludCliente.alergias.map((t) => ({ termino: t, tipo: "Alergia" })),
        ...saludCliente.intolerancias.map((t) => ({ termino: t, tipo: "Intolerancia" })),
      ])
    : [];
  const clavesAlerta = new Set(alertas.map((a) => `${a.dia}|${a.momento}|${a.alimento}`));

  if (cargando) {
    return (
      <div role="status" aria-label="Cargando" className="flex min-h-screen items-center justify-center bg-stone-50">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
      </div>
    );
  }

  if (!cliente) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-stone-50 px-5 font-sans text-stone-900">
        <p>{errorCarga || "No encontramos a este cliente."}</p>
        <Link href="/HomeNutri" className={botonSec}>← Volver</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4">
          <Link href="/HomeNutri" className={botonSec}>← Volver</Link>
          <span className="text-xl font-semibold text-emerald-700">Amara</span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-5 py-8">
        <section className="relative isolate overflow-hidden rounded-2xl bg-emerald-700 px-6 py-8 text-white shadow-sm">
          <div aria-hidden className="absolute -right-8 -top-10 -z-10 h-40 w-40 rounded-full bg-white/10" />
          <div aria-hidden className="absolute bottom-3 right-28 -z-10 h-14 w-14 rotate-12 rounded-2xl bg-white/10" />
          <h1 className="text-3xl font-semibold">{`${cliente.nombre} ${cliente.apellido}`.trim()}</h1>
          <p className="mt-1 text-emerald-50">{cliente.correo} · {cliente.edad} años</p>
          {cliente.estatus === "nuevo" && (
            <div role="status" className="mt-4 flex flex-col gap-3 rounded-2xl border border-white/30 bg-white/15 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-emerald-700">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8v5M12 16.5v.5" />
                  </svg>
                </span>
                <div>
                  <p className="font-semibold text-white">Cliente nuevo: falta completar el alta</p>
                  <p className="text-sm text-emerald-50">Registra sus medidas en Progreso para terminar de darlo de alta.</p>
                </div>
              </div>
              <button
                onClick={() => abrir("progreso")}
                className="shrink-0 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-700"
              >
                Registrar medidas
              </button>
            </div>
          )}
          {errorCarga && <p role="alert" className="mt-3 rounded-xl bg-red-50 text-red-500 px-4 py-2 text-sm">{errorCarga}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            {([["info", "Información"], ["historia", "Historia clínica"], ["cita", "Nueva cita"], ["progreso", "Progreso"]] as const).map(([k, t]) => (
              <button key={k} onClick={() => abrir(k)} className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-700">
                {t}
              </button>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold">Vamos a asignar una nueva dieta</h2>
            <p className="mt-1 text-stone-500">Genera la dieta semanal a partir de los datos de tu cliente y ajusta las porciones si lo deseas.</p>
          </div>
          <button onClick={() => abrir("dieta")} className={botonPrincipal}>Asignar dieta</button>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold">Dietas asignadas</h2>
          {dietas.length ? (
            <ul className="mt-3 divide-y divide-stone-200">
              {dietas.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-3">
                  <span>
                    <span className="block font-semibold">{d.nombre}</span>
                    <span className="text-sm text-stone-500">{fecha(d.asignada_en)}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {d.estado === "actual" && <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Actual</span>}
                    <button onClick={() => descargarDieta(d)} disabled={generandoPdf} className={botonSec}>{generandoPdf ? "Generando..." : "Descargar PDF"}</button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-xl bg-emerald-50 p-4 text-stone-500">Este cliente aún no tiene dietas asignadas.</p>
          )}
        </section>
      </main>

      {aviso && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-xl bg-stone-900 px-5 py-3 text-sm font-medium text-white shadow-lg">{aviso}</div>
      )}

      {modal === "historia" && (
        <Ventana titulo={`Historia clínica de ${cliente.nombre}`.trim()} onClose={cerrar}>
          <p className="mb-4 text-sm text-stone-500">Todo lo que se registró al dar de alta al cliente. Para corregir sus datos básicos o su información de salud, usa el botón Información.</p>
          <div className="space-y-5">
            {seccionesDe(cliente as unknown as Ficha).map((sec) => (
              <section key={sec.titulo}>
                <h3 className="border-b border-stone-200 pb-1 text-lg font-semibold text-emerald-700">{sec.titulo}</h3>
                {sec.campos.length > 0 && (
                  <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    {sec.campos.map(([etiqueta, valor]) => (
                      <div key={etiqueta}>
                        <dt className="text-sm text-stone-500">{etiqueta}</dt>
                        <dd className="mt-0.5 whitespace-pre-line">{valor}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {sec.etiquetas?.map((e) => (
                  <div key={e.titulo} className="mt-3">
                    <p className="text-sm text-stone-500">{e.titulo}</p>
                    <ul className="mt-1 flex flex-wrap gap-2">
                      {e.valores.map((v) => (
                        <li key={v} className="rounded-full bg-emerald-50 px-3 py-1 text-sm">{v}</li>
                      ))}
                    </ul>
                  </div>
                ))}
                {sec.analisis && sec.analisis.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {sec.analisis.map((a, i) => (
                      <li key={i} className="rounded-xl bg-emerald-50 p-3">
                        <p className="font-semibold">{a.parametro}</p>
                        <p className="mt-0.5 text-sm">
                          {a.resultado}
                          {a.referencia && <span className="text-stone-500"> · referencia: {a.referencia}</span>}
                        </p>
                        {a.fecha && <p className="text-sm text-stone-500">{new Date(`${a.fecha}T00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}</p>}
                        {a.interpretacion && <p className="mt-1 text-sm text-stone-500">{a.interpretacion}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </Ventana>
      )}

      {modal === "info" && (
        <Ventana titulo="Información del cliente" onClose={cerrar}>
          {confirmarBorrado ? (
            <div className="space-y-4">
              <p>¿Eliminar a <strong>{`${cliente.nombre} ${cliente.apellido}`.trim()}</strong>? Se borrarán sus datos, citas y dietas, y también su acceso. No se puede deshacer.</p>
              <div className="flex gap-2">
                <button onClick={() => setConfirmarBorrado(false)} disabled={guardando} className={botonSec}>Cancelar</button>
                <button onClick={eliminarCliente} disabled={guardando} className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-stone-900 hover:bg-orange-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 disabled:opacity-50">
                  {guardando ? "Eliminando..." : "Sí, eliminar"}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={guardarInfo} className="space-y-4">
              {INFO_CAMPOS.map(([k, etiqueta, tipo]) => (
                <div key={k}>
                  <label htmlFor={k} className="mb-1 block text-sm font-medium">{etiqueta}</label>
                  {tipo === "select" ? (
                    <select id={k} name={k} required defaultValue={String((cliente as unknown as Record<string, unknown>)[k] ?? "")} className={inputClase}>
                      <option value="" disabled>Selecciona una opción</option>
                      {(() => {
                        const actual = String((cliente as unknown as Record<string, unknown>)[k] ?? "");
                        const base = OPCIONES_SELECT[k];
                        const lista = actual && !base.includes(actual) ? [actual, ...base] : base; // conserva valores anteriores
                        return lista.map((o) => <option key={o} value={o}>{o}</option>);
                      })()}
                    </select>
                  ) : (
                  <input
                    id={k}
                    name={k}
                    type={tipo}
                    defaultValue={String((cliente as unknown as Record<string, unknown>)[k] ?? "")}
                    inputMode={tipo === "tel" ? "numeric" : undefined}
                    pattern={tipo === "tel" ? "[0-9]{10}" : undefined}
                    maxLength={tipo === "tel" ? 10 : undefined}
                    title={tipo === "tel" ? "10 dígitos, solo números" : undefined}
                    onInput={tipo === "tel" ? soloDigitos : undefined}
                    required
                    className={inputClase}
                  />
                  )}
                </div>
              ))}
              <div>
                <label htmlFor="correo" className="mb-1 block text-sm font-medium">Correo electrónico</label>
                <input id="correo" value={cliente.correo} disabled readOnly className={inputClase} />
                <p className="mt-1 text-sm text-stone-500">El correo es el usuario de acceso del cliente y no se puede cambiar aquí.</p>
              </div>
              <div className="border-t border-stone-200 pt-4">
                <h3 className="mb-3 font-semibold">Salud y alimentación</h3>
                <BloqueSalud
                  prefijo="ficha"
                  condiciones={saludCond}
                  alergias={saludAlerg}
                  intolerancias={saludIntol}
                  onCondiciones={setSaludCond}
                  onAlergias={setSaludAlerg}
                  onIntolerancias={setSaludIntol}
                />
              </div>
              {msgInfo && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm">{msgInfo}</p>}
              <button type="submit" disabled={guardando} className={`${botonPrincipal} w-full`}>{guardando ? "Guardando..." : "Guardar datos"}</button>
              <button type="button" onClick={() => setConfirmarBorrado(true)} className="block w-full pt-2 text-center text-sm text-stone-500 underline-offset-4 hover:text-stone-900 hover:underline">
                Eliminar cliente
              </button>
            </form>
          )}
        </Ventana>
      )}

      {modal === "cita" && (
        <Ventana titulo="Nueva cita" onClose={cerrar}>
          <form onSubmit={guardarCita} className="space-y-4">
            <div>
              <label htmlFor="fecha" className="mb-1 block text-sm font-medium">Fecha</label>
              <input id="fecha" name="fecha" type="date" min={hoy || undefined} required className={inputClase} />
            </div>
            <div>
              <label htmlFor="hora" className="mb-1 block text-sm font-medium">Hora</label>
              <input id="hora" name="hora" type="time" required className={inputClase} />
              <p className="mt-1 text-sm text-stone-500">Cada cita dura 1 hora.</p>
            </div>
            {errorModal && <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorModal}</p>}
            <button type="submit" disabled={guardando} className={`${botonPrincipal} w-full`}>{guardando ? "Guardando..." : "Guardar"}</button>
          </form>
        </Ventana>
      )}

      {modal === "dieta" && (
        <Ventana titulo="Nueva dieta" onClose={cerrar} ancho="max-w-2xl">
          {cargandoDietas ? (
            <div role="status" className="py-12 text-center text-stone-500">
              <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
              Generando la dieta...
            </div>
          ) : (
            <div>
              {dietaGen ? (
                <>
                  <p className="text-stone-500">{dietaGen.resumen}</p>
                  <p className="mt-1 text-sm text-stone-500">Revisa la dieta y ajusta las porciones o los alimentos si lo deseas. Al guardar, se le asigna al cliente.</p>
                  {(saludCliente.alergias.length > 0 || saludCliente.intolerancias.length > 0 || saludCliente.condiciones.length > 0) && (
                    <div className="mt-3 rounded-xl bg-emerald-50 p-4 text-sm">
                      <p className="font-semibold">Ten presente al revisar</p>
                      {saludCliente.alergias.length > 0 && <p className="mt-1">Alergias: {saludCliente.alergias.join(", ")}</p>}
                      {saludCliente.intolerancias.length > 0 && <p className="mt-1">Intolerancias: {saludCliente.intolerancias.join(", ")}</p>}
                      {saludCliente.condiciones.length > 0 && <p className="mt-1">Condiciones: {saludCliente.condiciones.join(", ")}</p>}
                    </div>
                  )}
                  {alertas.length > 0 && (
                    <div role="alert" className="mt-3 rounded-xl bg-red-50 p-4 text-sm text-red-500">
                      <p className="font-semibold">Revisa estos alimentos: podrían contener algo que el cliente no puede comer.</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5">
                        {alertas.map((a, i) => (
                          <li key={i}>{a.dia} · {a.momento}: {a.alimento} ({a.motivo})</li>
                        ))}
                      </ul>
                      <p className="mt-2">Corrige el nombre del alimento o quítalo con la ✕; la revisión se actualiza al momento. Es automática y no detecta todas las variantes: la revisión final es tuya.</p>
                    </div>
                  )}
                  {dietaGen.meta && (
                    <p className="mt-3 text-sm text-stone-500">
                      Meta: {dietaGen.meta.kcal} kcal · P {dietaGen.meta.macros.p} % · C {dietaGen.meta.macros.c} % · G {dietaGen.meta.macros.g} %
                      {porcionesEditadas && dietaGen.totales && " · Los totales por día son estimaciones del generador y no se recalculan al editar porciones."}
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
                        {dietaGen.totales?.[dia] && dietaGen.meta && Math.abs(dietaGen.totales[dia].kcal - dietaGen.meta.kcal) / dietaGen.meta.kcal > 0.1 && (
                          <p className="mt-2 rounded-lg bg-orange-500/15 px-3 py-2 text-sm">
                            Este día queda {Math.round((Math.abs(dietaGen.totales[dia].kcal - dietaGen.meta.kcal) / dietaGen.meta.kcal) * 100)} % {dietaGen.totales[dia].kcal > dietaGen.meta.kcal ? "por encima" : "por debajo"} de la meta ({dietaGen.meta.kcal} kcal). Puedes ajustar porciones o generar otra dieta.
                          </p>
                        )}
                        <div className="mt-3 space-y-5">
                          {comidas.map((c, ci) => (
                            <div key={c.momento}>
                              <p className="text-sm font-semibold text-emerald-700">{c.momento}</p>
                              {c.nombre && <p className="mt-0.5 font-semibold">{c.nombre}</p>}
                              {c.grupos.map((g, gi) => (
                                <div key={gi} className="mt-2">
                                  {g.titulo && <p className="text-sm italic text-stone-500">{g.titulo}</p>}
                                  <ul className="mt-1 space-y-2">
                                    {g.items.map((it, ii) => (
                                      <li key={ii} className="flex items-center gap-2">
                                        <input
                                          aria-label={`Alimento (${dia}, ${c.momento})`}
                                          value={it.alimento}
                                          onChange={(e) => cambiarAlimento(dia, ci, gi, ii, e.target.value)}
                                          maxLength={80}
                                          className={`min-w-0 flex-1 rounded-lg border bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 ${
                                            clavesAlerta.has(`${dia}|${c.momento}|${it.alimento}`)
                                              ? "border-red-500 font-semibold text-red-500 focus:ring-red-500/20"
                                              : "border-stone-200 focus:border-emerald-700 focus:ring-emerald-700/20"
                                          }`}
                                        />
                                        <input
                                          aria-label={`Porción de ${it.alimento} (${dia}, ${c.momento})`}
                                          value={it.porcion}
                                          onChange={(e) => cambiarPorcion(dia, ci, gi, ii, e.target.value)}
                                          maxLength={40}
                                          className="w-28 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => quitarAlimento(dia, ci, gi, ii)}
                                          aria-label={`Quitar ${it.alimento} (${dia}, ${c.momento})`}
                                          className="rounded-lg px-2 py-1 text-stone-500 hover:text-red-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                                        >
                                          ✕
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                </>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void generarDieta();
                  }}
                  className="space-y-4"
                >
                  <p className="text-stone-500">Indica el objetivo y la actividad del cliente. Con estos datos y su ficha se genera la dieta de la semana.</p>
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
                      {kcalSugerida
                        ? `Sugerida con la fórmula de Mifflin-St Jeor y los datos más recientes del cliente. Ajústala si es necesario (por ejemplo, en embarazo o lactancia).`
                        : "Faltan el peso o la talla del cliente para sugerirla: captura sus medidas en Progreso o escribe la meta."}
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
                          <input
                            id={`macro-${k}`}
                            type="number"
                            inputMode="numeric"
                            min={5}
                            max={70}
                            value={macroTxt[k]}
                            onChange={(e) => setMacroEdit({ ...macroTxt, [k]: e.target.value })}
                            className={inputClase}
                          />
                          {gramos && <p className="mt-1 text-xs text-stone-500">≈ {gramos[k]} g al día</p>}
                        </div>
                      ))}
                    </div>
                    <p className={`mt-1 text-sm ${sumaMacros === 100 ? "text-stone-500" : "text-red-500"}`}>
                      Suma: {sumaMacros} % {sumaMacros === 100 ? "" : "(debe ser 100 %)"}
                    </p>
                    {macroEdit !== null && (
                      <button type="button" onClick={() => setMacroEdit(null)} className="mt-1 text-sm font-medium text-emerald-700 hover:underline">Usar el reparto sugerido para este objetivo</button>
                    )}
                  </fieldset>
                  <div>
                    <label htmlFor="notaDieta" className="mb-1 block text-sm font-medium">Indicaciones adicionales (opcional)</label>
                    <textarea id="notaDieta" rows={3} maxLength={500} value={notaDieta} onChange={(e) => setNotaDieta(e.target.value)} placeholder="Por ejemplo: más proteína en la cena, evitar platillos con mucho tiempo de preparación." className={inputClase} />
                    <p className="mt-1 text-sm text-stone-500">No escribas nombre ni datos de contacto del cliente.</p>
                  </div>
                  {errorModal && <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorModal}</p>}
                  <button type="submit" className={`${botonPrincipal} w-full`}>Generar dieta</button>
                </form>
              )}
              {dietaGen && errorModal && <p role="alert" className="mt-4 rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorModal}</p>}
              {dietaGen && (
                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <button type="button" onClick={() => setDietaGen(null)} disabled={guardando} className={botonSec}>Cambiar datos</button>
                  <button type="button" onClick={generarDieta} disabled={guardando} className={botonSec}>Generar otra dieta</button>
                  <button onClick={asignarDieta} disabled={guardando} className={`${botonPrincipal} flex-1`}>{guardando ? "Guardando..." : alertas.length ? "Guardar de todos modos" : "Guardar dieta"}</button>
                </div>
              )}
            </div>
          )}
        </Ventana>
      )}

      {modal === "asignada" && dietaAsignada && (
        <Ventana titulo="Dieta asignada" onClose={cerrar} ancho="max-w-md">
          <p className="text-stone-500">La dieta ya está asignada a {cliente.nombre}. Puedes descargarla en PDF ahora o más tarde desde "Dietas asignadas".</p>
          {errorModal && <p role="alert" className="mt-4 rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorModal}</p>}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button onClick={cerrar} className={botonSec}>Cerrar</button>
            <button onClick={() => bajarPdf(dietaAsignada.dias, dietaAsignada.fecha)} disabled={generandoPdf} className={`${botonPrincipal} flex-1`}>
              {generandoPdf ? "Generando PDF..." : "Descargar PDF"}
            </button>
          </div>
        </Ventana>
      )}

      {modal === "progreso" && (
        <>
          <Ventana titulo="Progreso del cliente" onClose={cerrar} ancho="max-w-4xl">
            <div className="grid gap-8 pb-12 md:grid-cols-2">
              <div>
                <h3 className="mb-3 font-semibold">Cambio desde la primera consulta</h3>
                <Donas metricas={metricas} />
              </div>
              <form onSubmit={actualizarProgreso}>
                <h3 className="mb-3 font-semibold">Datos actuales</h3>
                {!inicio && <p className="mb-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm">Aún no hay datos de inicio: lo que guardes ahora se registrará como datos de inicio.</p>}
                <div className="mb-3">
                  <label htmlFor="motivo_consulta" className="mb-1 block text-xs font-medium text-stone-500">Motivo de consulta</label>
                  <textarea id="motivo_consulta" name="motivo_consulta" rows={3} required defaultValue={cliente.motivo_consulta} className={inputClase} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {CAMPOS_MEDIDAS.map(([k, n, u]) => (
                    <div key={k}>
                      <label htmlFor={k} className="mb-1 block text-xs font-medium text-stone-500">{n}{u && ` (${u})`}</label>
                      <input id={k} name={k} type="number" step="any" min="0" required defaultValue={base?.[k] ?? ""} className={inputClase} />
                    </div>
                  ))}
                </div>
                {errorModal && <p role="alert" className="mt-4 rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorModal}</p>}
                <button type="submit" disabled={guardando} className={`${botonPrincipal} mt-5 w-full`}>{guardando ? "Guardando..." : "Actualizar"}</button>
              </form>
            </div>
          </Ventana>
          <BotonOjo visible={verDatos} onClick={() => setVerDatos((v) => !v)} />
          {verDatos && (
            <Ventana titulo="Datos de inicio y actuales" onClose={() => setVerDatos(false)} z="z-[60]">
              <TablaDatos metricas={metricas} />
            </Ventana>
          )}
        </>
      )}
    </div>
  );
}