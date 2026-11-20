"use client";

import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cargarPaciente, guardarPaciente, cargarPacientes } from "@/lib/pacientes";
import Ventana from "@/components/Ventana";
import { Donas, TablaDatos, BotonOjo } from "@/components/Progreso";
import { COLUMNAS_MEDIDAS, COLUMNAS_MEDIDAS_CITA, resumenMedidas, type MedidasDeCita, construirMetricas, leerMedidas, type Medidas } from "@/lib/medidas";
import { CamposMedidas } from "@/components/CamposMedidas";
import { FrecuenciaLectura } from "@/components/TablaFrecuencia";
import { GENEROS, ESTADOS_CIVILES } from "@/lib/historia";
import { limpiarRecomendaciones, type ComidaDieta } from "@/lib/dieta";
import { estructuradosDe } from "@/lib/historia";
import { BloqueSalud } from "@/components/CamposSalud";
import { seccionesDe, type Ficha } from "@/lib/ficha";
import { PdfAnalisis } from "@/components/PdfAnalisis";
import { EstrellasLectura } from "@/components/Estrellas";
import { descargarDietaPdf, precargarPdf } from "@/lib/dietaPdf";
import { cargarFirma, progresoPdf } from "@/lib/firma";

type Modal = null | "info" | "historia" | "cita" | "progreso";
type Cliente = {
  id: string; nombre: string; apellido: string; correo: string; telefono: string; fecha_nacimiento: string;
  genero: string; estado_civil: string; motivo_consulta: string; estatus: string; edad: number; colonia: string; municipio: string; codigo_postal: string; historia: Record<string, unknown> | null;
};
type Dieta = { id: string; nombre: string; estado: string; asignada_en: string; reemplazada_en: string | null; kcal: number | null; objetivo: string | null };
import { enlaceRecordatorio } from "@/lib/whatsapp";
type CitaHist = { id: string; fecha_hora: string; estado: string; pago_estado: string; monto: number | null; satisfaccion: number | null; satisfaccion_comentario: string | null; motivo_cancelacion?: string | null };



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
  const [previa, setPrevia] = useState<Medidas | null>(null); // registro anterior al actual (última visita)

  const [modal, setModal] = useState<Modal>(null);
  const [aviso, setAviso] = useState("");
  const [errorModal, setErrorModal] = useState("");
  const [msgInfo, setMsgInfo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  // Salud del paciente (se edita en "Datos del paciente").
  const [saludCond, setSaludCond] = useState<string[]>([]);
  const [saludAlerg, setSaludAlerg] = useState<string[]>([]);
  const [saludIntol, setSaludIntol] = useState<string[]>([]);
  const [verDatos, setVerDatos] = useState(false);
  const [citasHist, setCitasHist] = useState<CitaHist[]>([]);
  const [medidasCita, setMedidasCita] = useState<Record<string, MedidasDeCita>>({});
  const [hoy, setHoy] = useState("");

  const cargar = useCallback(async () => {
    const [c, d, m, ci] = await Promise.all([
      // Los datos personales están cifrados: los descifra el servidor.
      cargarPaciente(id).then((data) => ({ data, error: null as unknown })).catch((error) => ({ data: null, error })),
      supabase.from("dietas").select("id, nombre, estado, asignada_en, reemplazada_en, kcal, objetivo").eq("cliente_id", id).order("asignada_en", { ascending: false }),
      supabase.from("medidas").select(`tipo, ${COLUMNAS_MEDIDAS}`).eq("cliente_id", id).order("created_at", { ascending: false }),
      supabase.from("citas").select("id, fecha_hora, estado, pago_estado, monto, satisfaccion, satisfaccion_comentario, motivo_cancelacion").eq("cliente_id", id).order("fecha_hora", { ascending: false }),
    ]);
    if (c.error || d.error || m.error || ci.error) setErrorCarga("No pudimos cargar la información del paciente. Recarga la página.");
    setCliente(c.data as unknown as Cliente | null);
    setDietas((d.data ?? []) as Dieta[]);
    setCitasHist((ci.data ?? []) as CitaHist[]);
    const mc = await supabase.from("medidas").select(COLUMNAS_MEDIDAS_CITA).eq("cliente_id", id).not("cita_id", "is", null).order("created_at", { ascending: true });
    const porCita: Record<string, MedidasDeCita> = {};
    for (const x of (mc.data ?? []) as MedidasDeCita[]) porCita[x.cita_id] = x; // el más reciente de cada cita
    setMedidasCita(porCita);
    const filas = (m.data ?? []) as unknown as Medidas[];
    setInicio(filas.find((x) => x.tipo === "inicio") ?? null);
    setActual(filas.find((x) => x.tipo === "actual") ?? null); // la más reciente (orden descendente)
    setPrevia(filas.length > 1 ? filas[1] : null); // filas va de la más reciente a la más antigua
    setCargando(false);
  }, [supabase, id]);

  useEffect(() => { precargarPdf(); }, []);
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

  // Regresa a donde venía el nutriólogo (Mis pacientes o Citas de hoy); si abrió la ficha directo, va a Mis pacientes.
  function volver() {
    if (window.history.length > 1) router.back();
    else router.push("/MisPacientes");
  }

  function abrir(m: Exclude<Modal, null>) {
    setModal(m);
    setMsgInfo("");
    setErrorModal("");
    setConfirmarBorrado(false);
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
    const errGuardar = await guardarPaciente(id, { ...nuevos, historia });
    setGuardando(false);
    if (errGuardar) return setMsgInfo(errGuardar);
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
      if (error.code !== "23P01") return setErrorModal("No se pudo guardar la cita. Inténtalo de nuevo.");
      // 23P01 = la base de datos detectó que la cita se traslapa con otra del mismo nutriólogo: se busca con quién para decírselo.
      const desde = new Date(cuando.getTime() - 3600_000).toISOString();
      const hasta = new Date(cuando.getTime() + 3600_000).toISOString();
      const { data: otras } = await supabase.from("citas").select("fecha_hora, estado, concluida_en, cliente_id").neq("estado", "cancelada").gt("fecha_hora", desde).lt("fecha_hora", hasta);
      // Una cita concluida antes de tiempo solo ocupa hasta su hora de término (igual que la regla de la base de datos).
      const finDe = (c: { fecha_hora: string; estado: string; concluida_en: string | null }) => {
        const ini = new Date(c.fecha_hora).getTime();
        if (c.estado !== "concluida" || !c.concluida_en) return ini + 3600_000;
        return Math.max(Math.min(new Date(c.concluida_en).getTime(), ini + 3600_000), ini + 60_000);
      };
      const nueva = cuando.getTime();
      const o = (otras as unknown as { fecha_hora: string; estado: string; concluida_en: string | null; cliente_id: string }[] | null)?.find((c) => new Date(c.fecha_hora).getTime() < nueva + 3600_000 && finDe(c) > nueva);
      const otro = o ? await cargarPaciente(o.cliente_id).catch(() => null) : null;
      const quien = otro ? `${otro.nombre} ${otro.apellido}`.trim() : "";
      const hora = o ? new Date(o.fecha_hora).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }) : "";
      return setErrorModal(
        quien
          ? `Ese horario se cruza con la cita de ${quien} a las ${hora}. Las citas duran 1 hora, o hasta que se concluyen; elige otra hora.`
          : "Ya tienes una cita que se cruza con ese horario. Las citas duran 1 hora, o hasta que se concluyen; elige otra hora."
      );
    }
    cerrar();
    setAviso("Cita creada con éxito");
  }

  async function bajarPdf(dias: Record<string, ComidaDieta[]>, fechaTxt: string, recomendaciones: string[] = []) {
    if (!cliente) return;
    setGenerandoPdf(true);
    setErrorModal("");
    setErrorCarga("");
    try {
      await descargarDietaPdf(dias, { cliente: `${cliente.nombre} ${cliente.apellido}`.trim(), fecha: fechaTxt, recomendaciones, progreso: progresoPdf(inicio, actual, previa), nutriologo: await cargarFirma(supabase) });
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
    const contenido = data?.contenido as { dias?: Record<string, ComidaDieta[]>; recomendaciones?: unknown } | null;
    const dias = contenido?.dias;
    if (error || !dias || !Object.keys(dias).length) return setErrorCarga("No se pudo cargar la dieta para descargarla.");
    await bajarPdf(dias, fecha(d.asignada_en), limpiarRecomendaciones(contenido?.recomendaciones));
  }

  async function actualizarProgreso(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const motivo = String(f.get("motivo_consulta") ?? "").trim();
    if (!motivo) return setErrorModal("Escribe el motivo de consulta.");
    const { fila, error: errMed } = leerMedidas(f);
    if (!fila) return setErrorModal(errMed ?? "Revisa los datos capturados.");
    setGuardando(true);
    setErrorModal("");
    // El motivo de consulta se actualiza solo si cambió.
    if (motivo !== cliente?.motivo_consulta) {
      const errMotivo = await guardarPaciente(id, { motivo_consulta: motivo });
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
      router.push("/MisPacientes");
    } catch {
      setGuardando(false);
      setConfirmarBorrado(false);
      setMsgInfo("No se pudo eliminar al paciente. Inténtalo de nuevo.");
    }
  }

  const metricas = construirMetricas(inicio, actual);
  const base = actual ?? inicio;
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
        <p>{errorCarga || "No encontramos a este paciente."}</p>
        <button onClick={volver} className={botonSec}>← Volver</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4">
          <button onClick={volver} className={botonSec}>← Volver</button>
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
                  <p className="font-semibold text-white">Paciente nuevo: falta completar el alta</p>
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

        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold">Historial de dietas</h2>
          {dietas.length ? (
            <ul className="mt-3 divide-y divide-stone-200">
              {dietas.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-3">
                  <span>
                    <span className="block font-semibold">{d.nombre}</span>
                    <span className="text-sm text-stone-500">{fecha(d.asignada_en)}{d.reemplazada_en ? ` al ${fecha(d.reemplazada_en)}` : " · vigente"}{d.kcal ? ` · ${d.kcal.toLocaleString("es-MX")} kcal` : ""}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {d.estado === "actual" && <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Actual</span>}
                    <button onClick={() => descargarDieta(d)} disabled={generandoPdf} className={botonSec}>{generandoPdf ? "Generando..." : "Descargar PDF"}</button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-xl bg-emerald-50 p-4 text-stone-500">Este paciente aún no tiene dietas asignadas.</p>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold">Historial de citas</h2>
          {citasHist.length ? (
            <ul className="mt-3 divide-y divide-stone-200">
              {citasHist.map((c) => (
                <li key={c.id} className="py-3">
                  <p className="font-semibold">
                    {new Date(c.fecha_hora).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {new Date(c.fecha_hora).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false })}
                  </p>
                  <p className="text-sm text-stone-500">
                    {{ programada: "Programada", en_proceso: "En proceso", concluida: "Concluida", cancelada: "Cancelada" }[c.estado] ?? c.estado}
                    {c.estado === "cancelada" && c.motivo_cancelacion && ` · Motivo: ${c.motivo_cancelacion}`}
                    {c.estado !== "cancelada" && ` · ${c.pago_estado === "pagado" && c.monto != null ? `Pagada: ${c.monto.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}` : "Pago pendiente"}`}
                  </p>
                  {medidasCita[c.id] && resumenMedidas(medidasCita[c.id]) && (
                    <p className="text-sm text-stone-500">
                      {resumenMedidas(medidasCita[c.id])}
                      {medidasCita[c.id].sin_cambios && <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs">sin cambios</span>}
                    </p>
                  )}
                  {c.estado === "programada" && new Date(c.fecha_hora) > new Date() && cliente && enlaceRecordatorio(cliente.telefono, cliente.nombre, c.fecha_hora) && (
                    <a
                      href={enlaceRecordatorio(cliente.telefono, cliente.nombre, c.fecha_hora)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-700/30 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M20.5 3.5A11.8 11.8 0 0 0 12 0 12 12 0 0 0 1.7 17.9L0 24l6.3-1.6A12 12 0 0 0 12 24a12 12 0 0 0 8.5-20.5zM12 22a10 10 0 0 1-5.1-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A10 10 0 1 1 12 22zm5.5-7.5c-.3-.1-1.8-.9-2-1s-.5-.1-.7.1-.8 1-1 1.2-.4.2-.7.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.1c-.2-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.7 3.7 0 0 0-1.1 2.7c0 1.6 1.2 3.2 1.3 3.4s2.300 3.500 5.600 4.900c2 .9 2.800.9 3.800.8.600-.1 1.800-.7 2-1.400s.3-1.300.2-1.400-.3-.2-.6-.3z"/></svg>
                      Recordar por WhatsApp
                    </a>
                  )}
                  {c.estado === "concluida" && (
                    c.satisfaccion ? (
                      <div className="mt-1">
                        <EstrellasLectura valor={c.satisfaccion} />
                        {c.satisfaccion_comentario && <p className="text-sm text-stone-500">“{c.satisfaccion_comentario}”</p>}
                      </div>
                    ) : (
                      <p className="mt-1 text-sm text-stone-500">Sin calificar por el paciente</p>
                    )
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-xl bg-emerald-50 p-4 text-stone-500">Este paciente aún no tiene citas.</p>
          )}
        </section>
      </main>

      {aviso && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-xl bg-stone-900 px-5 py-3 text-sm font-medium text-white shadow-lg">{aviso}</div>
      )}

      {modal === "historia" && (
        <Ventana titulo={`Historia clínica de ${cliente.nombre}`.trim()} onClose={cerrar}>
          <p className="mb-4 text-sm text-stone-500">Todo lo que se registró al dar de alta al paciente. Para corregir sus datos básicos o su información de salud, usa el botón Información.</p>
          <div className="space-y-5">
            {seccionesDe(cliente as unknown as Ficha).map((sec) => (
              <section key={sec.titulo}>
                <h3 className="border-b border-stone-200 pb-1 text-lg font-semibold text-emerald-700">{sec.titulo}</h3>
                {sec.campos.length > 0 && (
                  <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    {sec.campos.map(([etiqueta, valor]) => (
                      <div key={etiqueta} className="min-w-0">
                        <dt className="text-sm text-stone-500">{etiqueta}</dt>
                        <dd className="mt-0.5 whitespace-pre-line [overflow-wrap:anywhere]">{valor}</dd>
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
                {sec.frecuencia && sec.frecuencia.length > 0 && (
                  <div className="mt-3">
                    <p className="mb-1 text-sm text-stone-500">Frecuencia de consumo por grupos de alimentos</p>
                    <FrecuenciaLectura filas={sec.frecuencia} />
                  </div>
                )}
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
                        {a.archivo && <PdfAnalisis clienteId={id} indice={i} nombre={a.archivo_nombre} />}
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
        <Ventana titulo="Información del paciente" onClose={cerrar}>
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
                <p className="mt-1 text-sm text-stone-500">El correo es el usuario de acceso del paciente y no se puede cambiar aquí.</p>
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
                Eliminar paciente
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

      {modal === "progreso" && (
        <>
          <Ventana titulo="Progreso del paciente" onClose={cerrar} ancho="max-w-4xl">
            <div className={`grid gap-8 pb-12 ${cliente.estatus === "nuevo" ? "md:grid-cols-2" : ""}`}>
              <div>
                <h3 className="mb-3 font-semibold">Cambio desde la primera consulta</h3>
                <Donas metricas={metricas} />
              </div>
              {cliente.estatus === "nuevo" && (
                <form onSubmit={actualizarProgreso}>
                  <h3 className="mb-3 font-semibold">Datos actuales</h3>
                  {!inicio && <p className="mb-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm">Aún no hay datos de inicio: lo que guardes ahora se registrará como datos de inicio.</p>}
                  <div className="mb-3">
                    <label htmlFor="motivo_consulta" className="mb-1 block text-xs font-medium text-stone-500">Motivo de consulta</label>
                    <textarea id="motivo_consulta" name="motivo_consulta" rows={3} required defaultValue={cliente.motivo_consulta} className={inputClase} />
                  </div>
                  <CamposMedidas prefijo="p" clase={inputClase} valoresIniciales={base} />
                  {errorModal && <p role="alert" className="mt-4 rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorModal}</p>}
                  <button type="submit" disabled={guardando} className={`${botonPrincipal} mt-5 w-full`}>{guardando ? "Guardando..." : "Actualizar"}</button>
                </form>
              )}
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
