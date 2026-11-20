"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cargarPacientes, type DatosPaciente } from "@/lib/pacientes";
import Ventana from "@/components/Ventana";

const FRASES = [
  "Bienvenido de nuevo. Tus pacientes cuentan contigo hoy.",
  "Cada consulta es una oportunidad de cambiar un hábito.",
  "Un buen plan empieza con escuchar bien. Buen día.",
  "El progreso de tus pacientes también es tu trabajo bien hecho.",
  "Qué gusto verte. Revisemos cómo viene la agenda.",
];
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const SEMANA = ["L", "M", "X", "J", "V", "S", "D"];

import { enlaceRecordatorio } from "@/lib/whatsapp";
import QrCobro from "@/components/QrCobro";
const capitalizar = (t: string) => (t ? t.charAt(0).toLocaleUpperCase("es-MX") + t.slice(1).toLocaleLowerCase("es-MX") : t);
const nombreCompleto = (c: { nombre: string; apellido?: string | null }) => `${c.nombre} ${c.apellido ?? ""}`.trim();
type Cita = { id: string; pacienteId: string; telefono: string; fechaHora: string; fecha: string; hora: string; cliente: string; estado: string; monto: number | null; pagado: boolean; metodo: string | null; motivoCancelacion: string | null };
const METODOS = [["efectivo", "Efectivo"], ["transferencia", "Transferencia"], ["tarjeta", "Tarjeta"]] as const;
const Palomita = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Cita concluida">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
type Perfil = { nombre: string | null; apellido: string | null; celular: string | null; correo: string | null; link_cobro: string | null };
type FilaCita = { id: string; cliente_id: string; fecha_hora: string; estado: string; monto: number | null; pago_estado: string; pago_metodo: string | null; motivo_cancelacion: string | null; clientes: { nombre: string; apellido: string; telefono: string | null } | { nombre: string; apellido: string; telefono: string | null }[] | null };

const claveDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hora = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export default function HomeNutri() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [hoy, setHoy] = useState<Date | null>(null);
  const [ahora, setAhora] = useState<Date | null>(null); // se actualiza cada minuto para marcar la cita "Siguiente"
  const [frase, setFrase] = useState("");
  const [menu, setMenu] = useState(false);
  const [perfilAbierto, setPerfilAbierto] = useState(false);
  const [mes, setMes] = useState<Date | null>(null);
  const [dia, setDia] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [totalPacientes, setTotalPacientes] = useState(0);
  const [citas, setCitas] = useState<Cita[]>([]);

  // Pago de una cita: el nutriólogo captura el monto y el método cada vez.
  const [citaPago, setCitaPago] = useState<Cita | null>(null);
  const [citaCancelar, setCitaCancelar] = useState<Cita | null>(null);
  const [motivoCancel, setMotivoCancel] = useState("");
  const [errorCancel, setErrorCancel] = useState("");
  const [cancelando, setCancelando] = useState(false);
  const [guardandoPago, setGuardandoPago] = useState(false);
  const [errorPago, setErrorPago] = useState("");
  const [linkCopiado, setLinkCopiado] = useState(false);

  // Link de cobro propio del nutriólogo (Stripe, Mercado Pago, su banco...). Se guarda en su perfil.
  const [linkInput, setLinkInput] = useState("");
  const [guardandoLink, setGuardandoLink] = useState(false);
  const [msgLink, setMsgLink] = useState("");
  const [errorLink, setErrorLink] = useState("");

  async function cerrarSesion() {
    await supabase.auth.signOut();
    router.push("/start");
    router.refresh();
  }

  useEffect(() => {
    const ahora = new Date();
    setHoy(ahora);
    setAhora(ahora);
    setMes(new Date(ahora.getFullYear(), ahora.getMonth(), 1));
    setDia(claveDia(ahora));
    setFrase(FRASES[Math.floor(Math.random() * FRASES.length)]);
    let activo = true;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      // Las políticas de seguridad (RLS) hacen que solo lleguen los datos de este nutriólogo.
      const [p, c, ci] = await Promise.all([
        supabase.from("perfiles").select("nombre, apellido, celular, correo, link_cobro").eq("id", user.id).maybeSingle(),
        supabase.from("clientes").select("id", { count: "exact", head: true }),
        supabase.from("citas").select("id, cliente_id, fecha_hora, estado, monto, pago_estado, pago_metodo, motivo_cancelacion").order("fecha_hora"),
      ]);
      if (!activo) return;
      if (p.error || c.error || ci.error) setError("No pudimos cargar tus datos. Recarga la página para intentarlo de nuevo.");
      // Los datos personales están cifrados: se piden al servidor, que los descifra solo para este nutriólogo.
      let pac: Record<string, DatosPaciente> = {};
      try {
        pac = await cargarPacientes([...new Set(((ci.data ?? []) as { cliente_id: string }[]).map((x) => x.cliente_id))]);
      } catch {
        setError("No pudimos cargar los datos de tus pacientes. Recarga la página para intentarlo de nuevo.");
      }
      if (!activo) return;
      setPerfil(p.data);
      setTotalPacientes(c.count ?? 0);
      setCitas(
        ((ci.data ?? []) as unknown as FilaCita[]).map((x) => {
          const f = new Date(x.fecha_hora);
          const cl = pac[x.cliente_id];
          return { id: x.id, pacienteId: x.cliente_id, telefono: cl?.telefono ?? "", fechaHora: x.fecha_hora, fecha: claveDia(f), hora: hora(f), cliente: cl ? nombreCompleto(cl) : "Paciente", estado: x.estado, monto: x.monto == null ? null : Number(x.monto), pagado: x.pago_estado === "pagado", metodo: x.pago_metodo, motivoCancelacion: x.motivo_cancelacion };
        })
      );
      setCargando(false);
    })();
    return () => {
      activo = false;
    };
  }, [supabase]);

  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const celdas = useMemo(() => {
    if (!mes) return [];
    const inicio = (mes.getDay() + 6) % 7;
    const total = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    return [...Array(inicio).fill(null), ...Array.from({ length: total }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), i + 1))];
  }, [mes]);
  const hoyClave = hoy ? claveDia(hoy) : "";
  const citasHoy = citas.filter((c) => c.fecha === hoyClave);
  const horaActual = ahora ? hora(ahora) : "";
  const nombreNutri = nombreCompleto({ nombre: perfil?.nombre ?? "", apellido: perfil?.apellido }) || null;
  const citaEnProceso = citas.find((c) => c.estado === "en_proceso");
  const siguienteId = citasHoy.find((c) => c.estado === "programada" && c.hora >= horaActual)?.id;
  const citasActivasHoy = citasHoy.filter((c) => c.estado !== "cancelada").length;
  const citasDelDia = citas.filter((c) => c.fecha === dia);
  const cobradoDelDia = citasDelDia.reduce((t, c) => t + (c.pagado ? c.monto ?? 0 : 0), 0);
  const prefijoMes = mes ? `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, "0")}` : "";
  const cobradoDelMes = citas.reduce((t, c) => t + (c.pagado && c.fecha.startsWith(prefijoMes) ? c.monto ?? 0 : 0), 0);

  const [iniciando, setIniciando] = useState("");
  async function confirmarCancelacion(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!citaCancelar) return;
    const motivo = motivoCancel.trim().replace(/\s+/g, " ");
    if (motivo.length < 3) return setErrorCancel("Escribe el motivo de la cancelación.");
    setCancelando(true);
    setErrorCancel("");
    const { data, error: err } = await supabase
      .from("citas")
      .update({ estado: "cancelada", motivo_cancelacion: motivo.slice(0, 300), cancelada_en: new Date().toISOString() })
      .eq("id", citaCancelar.id)
      .in("estado", ["programada", "en_proceso"])
      .select("id");
    setCancelando(false);
    if (err || !data?.length) return setErrorCancel("No se pudo cancelar la cita. Solo se cancelan las citas programadas o en proceso y sin pago registrado.");
    setCitas((cs) => cs.map((x) => (x.id === citaCancelar.id ? { ...x, estado: "cancelada", motivoCancelacion: motivo.slice(0, 300) } : x)));
    setCitaCancelar(null);
  }

  async function iniciarCita(c: Cita) {
    setError("");
    if (c.estado === "programada") {
      // Solo una cita en proceso a la vez.
      const otra = citas.find((x) => x.estado === "en_proceso" && x.id !== c.id);
      if (otra) return setError(`Ya tienes una cita en proceso con ${otra.cliente}. Concluye esa cita antes de iniciar otra.`);
      setIniciando(c.id);
      const { error: err } = await supabase.from("citas").update({ estado: "en_proceso" }).eq("id", c.id);
      if (err) {
        setIniciando("");
        return setError(err.code === "23505" ? "Ya tienes otra cita en proceso. Concluye esa cita antes de iniciar otra." : "No se pudo iniciar la cita. Inténtalo de nuevo.");
      }
      setCitas((cs) => cs.map((x) => (x.id === c.id ? { ...x, estado: "en_proceso" } : x)));
    }
    // El botón se libera al salir: Next puede conservar esta pantalla en memoria al volver con "Salir".
    setIniciando("");
    router.push(`/Cita/${c.id}`);
  }

  async function guardarPago(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!citaPago) return;
    const f = new FormData(e.currentTarget);
    const monto = Math.round(Number(f.get("monto")) * 100) / 100;
    const metodo = String(f.get("metodo") ?? "");
    if (!(monto > 0)) return setErrorPago("Escribe un monto mayor a cero.");
    if (!METODOS.some(([v]) => v === metodo)) return setErrorPago("Elige cómo se pagó.");
    setGuardandoPago(true);
    setErrorPago("");
    const { error } = await supabase
      .from("citas")
      .update({ monto, pago_metodo: metodo, pago_estado: "pagado", pagada_en: new Date().toISOString() })
      .eq("id", citaPago.id);
    setGuardandoPago(false);
    if (error) return setErrorPago("No se pudo guardar el pago. Inténtalo de nuevo.");
    setCitas((cs) => cs.map((c) => (c.id === citaPago.id ? { ...c, monto, metodo, pagado: true } : c)));
    setCitaPago(null);
  }

  async function copiarLink() {
    if (!perfil?.link_cobro) return;
    try {
      await navigator.clipboard.writeText(perfil.link_cobro);
      setLinkCopiado(true);
    } catch {
      setErrorPago("No se pudo copiar; cópialo desde tu perfil.");
    }
  }

  async function guardarLink(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valor = linkInput.trim();
    if (valor) {
      let ok = false;
      try {
        ok = new URL(valor).protocol === "https:";
      } catch {
        ok = false;
      }
      if (!ok || valor.length > 500) return setErrorLink("Escribe un link válido que empiece con https://");
    }
    setGuardandoLink(true);
    setErrorLink("");
    setMsgLink("");
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("perfiles").update({ link_cobro: valor || null }).eq("id", user?.id ?? "");
    setGuardandoLink(false);
    if (error) return setErrorLink("No se pudo guardar el link. Inténtalo de nuevo.");
    setPerfil((p) => (p ? { ...p, link_cobro: valor || null } : p));
    setMsgLink(valor ? "Link guardado" : "Link eliminado");
  }

  // Solo para corregir un registro equivocado: la cita vuelve a "pendiente".
  async function quitarPago() {
    if (!citaPago) return;
    setGuardandoPago(true);
    setErrorPago("");
    const { error } = await supabase.from("citas").update({ monto: null, pago_metodo: null, pago_estado: "pendiente", pagada_en: null }).eq("id", citaPago.id);
    setGuardandoPago(false);
    if (error) return setErrorPago("No se pudo quitar el pago. Inténtalo de nuevo.");
    setCitas((cs) => cs.map((c) => (c.id === citaPago.id ? { ...c, monto: null, metodo: null, pagado: false } : c)));
    setCitaPago(null);
  }

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <span className="text-xl font-semibold text-emerald-700">Amara</span>
          <div className="relative">
            <button
              onClick={() => setMenu((v) => !v)}
              aria-label="Abrir menú"
              aria-expanded={menu}
              className="rounded-full border border-stone-200 p-2 hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />
              </svg>
            </button>
            {menu && (
              <div role="menu" className="absolute right-0 z-10 mt-2 w-44 rounded-xl border border-stone-200 bg-white p-1 shadow-lg">
                <button role="menuitem" onClick={() => { setMenu(false); setLinkInput(perfil?.link_cobro ?? ""); setMsgLink(""); setErrorLink(""); setPerfilAbierto(true); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50">
                  Perfil
                </button>
                <Link role="menuitem" href="/PerfilProfesional" onClick={() => setMenu(false)} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                  Perfil profesional
                </Link>
                <Link role="menuitem" href="/MisPacientes" onClick={() => setMenu(false)} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                  Mis pacientes
                </Link>
                <button role="menuitem" onClick={cerrarSesion} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50">
                  Cerrar sesión
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8">
        <section className="relative isolate overflow-hidden rounded-2xl bg-emerald-700 px-6 py-10 text-white shadow-sm md:px-10">
          <div aria-hidden className="absolute -right-10 -top-10 -z-10 h-44 w-44 rounded-full bg-white/10" />
          <div aria-hidden className="absolute bottom-4 right-24 -z-10 h-16 w-16 rotate-12 rounded-2xl bg-white/10" />
          <h1 className="text-3xl font-semibold md:text-4xl">{perfil?.nombre ? `Hola, ${capitalizar(perfil.nombre)}` : "Hola de nuevo"}</h1>
          <p className="mt-3 min-h-[3rem] max-w-xl text-lg text-emerald-50">{frase}</p>
          {citaEnProceso && (
            <div className="mt-5 flex flex-col gap-3 rounded-xl bg-white/15 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="min-w-0 text-base">
                <span className="block text-sm text-emerald-50">Tienes una cita en proceso</span>
                <span className="block truncate font-semibold">{citaEnProceso.cliente} · {citaEnProceso.hora}</span>
              </p>
              <button
                onClick={() => iniciarCita(citaEnProceso)}
                className="shrink-0 cursor-pointer rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-emerald-700 shadow-sm hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-700"
              >
                Continuar cita
              </button>
            </div>
          )}
        </section>

        {error && <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{error}</p>}

        <div className="grid gap-6 md:grid-cols-5">
          <section className="rounded-2xl border border-stone-200 border-l-4 border-l-emerald-700 bg-white p-6 shadow-sm md:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold">Citas de hoy</h2>
                <p className="text-sm capitalize text-stone-500">{hoy ? hoy.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" }) : ""}</p>
              </div>
              {!cargando && (
                <span className="rounded-full bg-emerald-50 px-4 py-1.5 text-sm font-semibold text-emerald-700">
                  {citasActivasHoy} {citasActivasHoy === 1 ? "cita" : "citas"}
                </span>
              )}
            </div>
            {cargando ? (
              <div role="status" aria-label="Cargando citas" className="flex justify-center py-10">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
              </div>
            ) : citasHoy.length ? (
              <ul className="mt-5 space-y-3">
                {citasHoy.map((c) => (
                  <li key={c.id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl px-4 py-4 transition-colors hover:bg-emerald-50 hover:ring-2 hover:ring-emerald-700/40 ${c.id === siguienteId ? "bg-emerald-50 ring-2 ring-emerald-700" : "bg-stone-50"}`}>
                    <span className="min-w-[4.5rem] text-2xl font-semibold">{c.hora}</span>
                    <div className="min-w-0 flex-1 basis-48">
                      <div className="flex items-center gap-2">
                        <span className={`min-w-0 truncate text-lg font-semibold ${c.estado === "cancelada" ? "text-stone-500 line-through" : ""}`}>{c.cliente}</span>
                        <Link
                          href={`/ClientPlan/${c.pacienteId}`}
                          aria-label={`Ver ficha de ${c.cliente}`}
                          title="Ver ficha del paciente"
                          className="shrink-0 cursor-pointer rounded-full text-stone-500 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                        >
                          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <circle cx="12" cy="12" r="10" />
                            <path d="M12 16v-4" />
                            <path d="M12 8h.01" />
                          </svg>
                        </Link>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {c.id === siguienteId && <span className="rounded-full bg-orange-500/15 px-3 py-1 text-xs font-semibold text-stone-900">Siguiente</span>}
                        {c.estado === "en_proceso" && <span className="rounded-full bg-orange-500/15 px-3 py-1 text-xs font-semibold text-stone-900">En proceso</span>}
                        {c.estado === "concluida" && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"><Palomita />Concluida</span>}
                        {c.estado === "cancelada" && <span className="rounded-full bg-stone-200 px-3 py-1 text-xs font-semibold text-stone-900">Cancelada</span>}
                        {c.estado === "cancelada" && c.motivoCancelacion && <span className="text-xs text-stone-500">Motivo: {c.motivoCancelacion}</span>}
                        {c.estado === "programada" && enlaceRecordatorio(c.telefono, c.cliente, c.fechaHora, nombreNutri) && (
                          <a
                            href={enlaceRecordatorio(c.telefono, c.cliente, c.fechaHora, nombreNutri)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-700/30 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                          >
                            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M20.5 3.5A11.8 11.8 0 0 0 12 0 12 12 0 0 0 1.7 17.9L0 24l6.3-1.6A12 12 0 0 0 12 24a12 12 0 0 0 8.5-20.5zM12 22a10 10 0 0 1-5.1-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A10 10 0 1 1 12 22zm5.5-7.5c-.3-.1-1.8-.9-2-1s-.5-.1-.7.1-.8 1-1 1.2-.4.2-.7.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.1c-.2-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.7 3.7 0 0 0-1.1 2.7c0 1.6 1.2 3.2 1.3 3.4s2.300 3.500 5.600 4.900c2 .9 2.800.9 3.800.8.600-.1 1.800-.7 2-1.400s.3-1.300.2-1.400-.3-.2-.6-.3z"/></svg>
                            Recordar por WhatsApp
                          </a>
                        )}
                        {c.estado !== "cancelada" && (
                          <button
                            onClick={() => { setErrorPago(""); setLinkCopiado(false); setCitaPago(c); }}
                            className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${c.pagado ? "border-emerald-700/30 bg-emerald-50 text-emerald-700" : "border-transparent bg-orange-500/15 text-stone-900 hover:bg-orange-500/25"}`}
                          >
                            {c.pagado && c.monto != null ? `Pagado · ${dinero(c.monto)}` : "Registrar pago"}
                          </button>
                        )}
                        {(c.estado === "programada" || c.estado === "en_proceso") && !c.pagado && (
                          <button
                            onClick={() => { setErrorCancel(""); setMotivoCancel(""); setCitaCancelar(c); }}
                            className="cursor-pointer rounded-full border border-red-500/40 px-3 py-1 text-xs font-semibold text-red-500 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                          >
                            Cancelar cita
                          </button>
                        )}
                      </div>
                    </div>
                    {(c.estado === "programada" || c.estado === "en_proceso") && (
                      <button
                        onClick={() => iniciarCita(c)}
                        disabled={iniciando === c.id}
                        className="w-full shrink-0 cursor-pointer rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-50 sm:w-auto"
                      >
                        {iniciando === c.id ? "Abriendo..." : c.estado === "en_proceso" ? "Continuar cita" : "Iniciar cita"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 rounded-xl bg-emerald-50 p-5 text-stone-500">No tienes citas hoy. Puedes agendar una desde la ficha de un paciente.</p>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm md:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">
                {mes ? `${MESES[mes.getMonth()]} ${mes.getFullYear()}` : ""}
              </h2>
              <div className="flex gap-1">
                <button aria-label="Mes anterior" onClick={() => mes && setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} className="rounded-lg px-3 py-1 text-stone-500 hover:bg-emerald-50 hover:text-stone-900">‹</button>
                <button aria-label="Mes siguiente" onClick={() => mes && setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} className="rounded-lg px-3 py-1 text-stone-500 hover:bg-emerald-50 hover:text-stone-900">›</button>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1 text-center text-sm">
              {SEMANA.map((d) => (
                <span key={d} className="py-1 text-stone-500">{d}</span>
              ))}
              {celdas.map((d, i) =>
                d ? (
                  <button
                    key={i}
                    onClick={() => setDia(claveDia(d))}
                    aria-pressed={dia === claveDia(d)}
                    className={`relative rounded-xl py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                      dia === claveDia(d) ? "bg-emerald-700 font-semibold text-white" : hoy && claveDia(d) === claveDia(hoy) ? "bg-emerald-50 font-semibold" : "hover:bg-stone-100"
                    }`}
                  >
                    {d.getDate()}
                    {citas.some((c) => c.fecha === claveDia(d) && c.estado === "programada") && (
                      <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-orange-500" />
                    )}
                  </button>
                ) : (
                  <span key={i} />
                )
              )}
            </div>
            <div className="mt-4 border-t border-stone-200 pt-4">
              <h3 className="font-semibold">Citas del {dia.split("-").reverse().join("/")}</h3>
              {cargando ? (
                <p role="status" className="mt-2 text-stone-500">Cargando citas...</p>
              ) : citasDelDia.length ? (
                <ul className="mt-2 space-y-2">
                  {citasDelDia.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl bg-emerald-50 px-4 py-3">
                      <span className="font-semibold">{c.hora}</span>
                      <span className={`flex-1 text-stone-500 ${c.estado === "cancelada" ? "line-through" : ""}`}>
                        {c.cliente}
                        {c.estado === "concluida" && <span className="inline-flex items-center gap-1 align-middle text-emerald-700"> · <Palomita />concluida</span>}{c.estado === "en_proceso" && " · en proceso"}
                        {c.estado === "cancelada" && ` · cancelada${c.motivoCancelacion ? `: ${c.motivoCancelacion}` : ""}`}
                      </span>
                      {c.estado === "programada" && enlaceRecordatorio(c.telefono, c.cliente, c.fechaHora, nombreNutri) && (
                        <a
                          href={enlaceRecordatorio(c.telefono, c.cliente, c.fechaHora, nombreNutri)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Recordar cita a ${c.cliente} por WhatsApp`}
                          className="rounded-full border border-emerald-700/30 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                        >
                          WhatsApp
                        </a>
                      )}
                      {c.estado !== "cancelada" && (
                        <button
                          onClick={() => { setErrorPago(""); setLinkCopiado(false); setCitaPago(c); }}
                          className={`rounded-full px-3 py-1 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${c.pagado ? "bg-emerald-700 text-white" : "bg-orange-500/15 text-stone-900 hover:bg-orange-500/25"}`}
                        >
                          {c.pagado && c.monto != null ? `Pagado · ${dinero(c.monto)}` : "Registrar pago"}
                        </button>
                      )}
                      {(c.estado === "programada" || c.estado === "en_proceso") && !c.pagado && (
                        <button
                          onClick={() => { setErrorCancel(""); setMotivoCancel(""); setCitaCancelar(c); }}
                          className="rounded-full border border-red-500/40 px-3 py-1 text-xs font-semibold text-red-500 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                        >
                          Cancelar cita
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-stone-500">No hay citas este día.</p>
              )}
              <p className="mt-3 text-sm text-stone-500">
                Cobrado hoy: <strong className="text-stone-900">{dinero(cobradoDelDia)}</strong> · en {mes ? MESES[mes.getMonth()].toLowerCase() : "el mes"}: <strong className="text-stone-900">{dinero(cobradoDelMes)}</strong>
              </p>
            </div>
          </section>
        </div>
      </main>

      {citaCancelar && (
        <Ventana titulo="Cancelar cita" onClose={() => setCitaCancelar(null)} ancho="max-w-md">
          <form onSubmit={confirmarCancelacion} className="space-y-4">
            <p className="text-stone-500">{citaCancelar.cliente} · {citaCancelar.hora}</p>
            <div>
              <label htmlFor="motivo-cancelacion" className="mb-1 block text-sm font-medium">Motivo de la cancelación</label>
              <textarea
                id="motivo-cancelacion"
                required
                rows={3}
                maxLength={300}
                value={motivoCancel}
                onChange={(e) => setMotivoCancel(e.target.value)}
                placeholder="Por ejemplo: el paciente avisó que no puede asistir"
                className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
              <p className="mt-1 text-xs text-stone-500">Queda guardado en el historial de citas del paciente y el horario se libera. Lo que ya capturaste en la cita (medidas, dieta) se conserva.</p>
            </div>
            {errorCancel && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{errorCancel}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={cancelando} className="rounded-xl bg-red-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-60">{cancelando ? "Cancelando..." : "Cancelar la cita"}</button>
              <button type="button" onClick={() => setCitaCancelar(null)} className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold hover:border-emerald-700 hover:text-emerald-700">Volver</button>
            </div>
          </form>
        </Ventana>
      )}

      {citaPago && (
        <Ventana titulo="Pago de la cita" onClose={() => setCitaPago(null)} ancho="max-w-md">
          <form onSubmit={guardarPago} className="space-y-4">
            <p className="text-stone-500">{citaPago.cliente} · {citaPago.hora}</p>
            <div>
              <label htmlFor="monto" className="mb-1 block text-sm font-medium">Monto (MXN)</label>
              <input id="monto" name="monto" type="number" inputMode="decimal" step="0.01" min="0.01" required defaultValue={citaPago.monto ?? ""} className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20" />
            </div>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">Método de pago</legend>
              <div className="flex flex-wrap gap-4">
                {METODOS.map(([v, n]) => (
                  <label key={v} className="flex cursor-pointer items-center gap-2">
                    <input type="radio" name="metodo" value={v} defaultChecked={citaPago.metodo === v} required className="h-4 w-4 accent-emerald-700" />
                    {n}
                  </label>
                ))}
              </div>
            </fieldset>
            {errorPago && <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorPago}</p>}
            <button type="submit" disabled={guardandoPago} className="w-full rounded-xl bg-emerald-700 px-5 py-3 text-base font-semibold text-white shadow-sm hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-50">
              {guardandoPago ? "Guardando..." : "Ya pagó: registrar pago"}
            </button>
            {!citaPago.pagado && (
              <div className="rounded-xl border border-stone-200 p-4">
                {perfil?.link_cobro ? (
                  <>
                    <p className="text-sm text-stone-500">¿Aún no paga? Comparte tu link de cobro y, cuando recibas el pago, regístralo aquí.</p>
                    <button type="button" onClick={copiarLink} className="mt-3 w-full rounded-xl border border-emerald-700 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                      {linkCopiado ? "Link copiado" : "Copiar mi link de cobro"}
                    </button>
                    <div className="mt-3"><QrCobro link={perfil.link_cobro} /></div>
                    <p className="mt-2 text-xs text-stone-500">Los pagos no son reembolsables.</p>
                  </>
                ) : (
                  <p className="text-sm text-stone-500">Para compartir un link de cobro con tus pacientes, agrégalo en tu perfil (menú → Perfil).</p>
                )}
              </div>
            )}
            {citaPago.pagado && (
              <button type="button" onClick={quitarPago} disabled={guardandoPago} className="block w-full text-center text-sm text-stone-500 underline-offset-4 hover:text-stone-900 hover:underline">
                Quitar este pago (fue un error)
              </button>
            )}
          </form>
        </Ventana>
      )}

      {perfilAbierto && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4" onClick={() => setPerfilAbierto(false)}>
          <div role="dialog" aria-modal="true" aria-label="Mi perfil" onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl">
            <div className="mb-4 flex items-start justify-between">
              <h2 className="text-xl font-semibold">Mi perfil</h2>
              <button onClick={() => setPerfilAbierto(false)} aria-label="Cerrar" className="rounded-lg p-1 text-stone-500 hover:text-stone-900">✕</button>
            </div>
            <dl className="space-y-4">
              {[
                ["Nombre", [perfil?.nombre, perfil?.apellido].filter(Boolean).join(" ") || "—"],
                ["Celular", perfil?.celular || "—"],
                ["Correo electrónico", perfil?.correo || "—"],
                ["Pacientes registrados", String(totalPacientes)],
              ].map(([t, v]) => (
                <div key={t}>
                  <dt className="text-sm text-stone-500">{t}</dt>
                  <dd className="text-lg">{v}</dd>
                </div>
              ))}
            </dl>
            <form onSubmit={guardarLink} className="mt-6 border-t border-stone-200 pt-5">
              <label htmlFor="link-cobro" className="mb-1 block text-sm font-medium">Mi link de cobro</label>
              <input
                id="link-cobro"
                type="url"
                inputMode="url"
                placeholder="https://..."
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
              <p className="mt-1 text-sm text-stone-500">Pega el link de pago de tu cuenta (Stripe, Mercado Pago, tu banco...). Lo copiarás desde cada cita para compartirlo con tu paciente.</p>
              {errorLink && <p role="alert" className="mt-3 rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorLink}</p>}
              {msgLink && <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm">{msgLink}</p>}
              <button type="submit" disabled={guardandoLink} className="mt-3 w-full rounded-xl bg-emerald-700 px-5 py-3 text-base font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-50">
                {guardandoLink ? "Guardando..." : "Guardar link"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
