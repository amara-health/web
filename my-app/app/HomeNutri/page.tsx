"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Ventana from "@/components/Ventana";

const FRASES = [
  "Bienvenido de nuevo. Tus clientes cuentan contigo hoy.",
  "Cada consulta es una oportunidad de cambiar un hábito.",
  "Un buen plan empieza con escuchar bien. Buen día.",
  "El progreso de tus clientes también es tu trabajo bien hecho.",
  "Qué gusto verte. Revisemos cómo viene la agenda.",
];
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const SEMANA = ["L", "M", "X", "J", "V", "S", "D"];

type Cliente = { id: string; nombre: string; apellido: string; correo: string; estatus: string };
const capitalizar = (t: string) => (t ? t.charAt(0).toLocaleUpperCase("es-MX") + t.slice(1).toLocaleLowerCase("es-MX") : t);
const nombreCompleto = (c: { nombre: string; apellido?: string | null }) => `${c.nombre} ${c.apellido ?? ""}`.trim();
type Cita = { id: string; fecha: string; hora: string; cliente: string; estado: string; monto: number | null; pagado: boolean; metodo: string | null };
const METODOS = [["efectivo", "Efectivo"], ["transferencia", "Transferencia"], ["tarjeta", "Tarjeta"]] as const;
const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
type Perfil = { nombre: string | null; apellido: string | null; celular: string | null; correo: string | null; link_cobro: string | null };
type Acceso = { debe: boolean; vigente: boolean; vence: string | null };
type FilaCita = { id: string; fecha_hora: string; estado: string; monto: number | null; pago_estado: string; pago_metodo: string | null; clientes: { nombre: string; apellido: string } | { nombre: string; apellido: string }[] | null };

const claveDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hora = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export default function HomeNutri() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [hoy, setHoy] = useState<Date | null>(null);
  const [frase, setFrase] = useState("");
  const [menu, setMenu] = useState(false);
  const [perfilAbierto, setPerfilAbierto] = useState(false);
  const [mes, setMes] = useState<Date | null>(null);
  const [dia, setDia] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [citas, setCitas] = useState<Cita[]>([]);

  // Pago de una cita: el nutriólogo captura el monto y el método cada vez.
  const [citaPago, setCitaPago] = useState<Cita | null>(null);
  const [guardandoPago, setGuardandoPago] = useState(false);
  const [errorPago, setErrorPago] = useState("");
  const [linkCopiado, setLinkCopiado] = useState(false);

  // Link de cobro propio del nutriólogo (Stripe, Mercado Pago, su banco...). Se guarda en su perfil.
  const [linkInput, setLinkInput] = useState("");
  const [guardandoLink, setGuardandoLink] = useState(false);
  const [msgLink, setMsgLink] = useState("");
  const [errorLink, setErrorLink] = useState("");

  // Cliente nuevo: modal con su contraseña temporal (cifrada en el servidor) y su estado de acceso.
  const [nuevoSel, setNuevoSel] = useState<Cliente | null>(null);
  const [acceso, setAcceso] = useState<Acceso | null>(null);
  const [cargandoAcceso, setCargandoAcceso] = useState(false);
  const [clave, setClave] = useState("");
  const [vencimiento, setVencimiento] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [errorClave, setErrorClave] = useState("");
  const [copiado, setCopiado] = useState(false);

  const fechaHora = (s: string) => new Date(s).toLocaleString("es-MX", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const venceTxt = vencimiento || acceso?.vence || "";

  async function abrirCliente(c: Cliente) {
    if (c.estatus !== "nuevo") {
      router.push(`/ClientPlan/${c.id}`);
      return;
    }
    setNuevoSel(c);
    setAcceso(null);
    setClave("");
    setVencimiento("");
    setMostrar(false);
    setConfirmando(false);
    setErrorClave("");
    setCopiado(false);
    setCargandoAcceso(true);
    const { data, error } = await supabase.rpc("estado_acceso_cliente", { p_cliente_id: c.id });
    const fila = Array.isArray(data) ? data[0] : data;
    if (error) console.error("estado_acceso_cliente:", error.message); // ayuda a diagnosticar (p. ej. falta la migración 005)
    if (!error && fila) {
      const vigente = !fila.vence || new Date(fila.vence) > new Date();
      setAcceso({ debe: !!fila.debe_cambiar, vence: fila.vence ?? null, vigente });
      if (fila.debe_cambiar && vigente) {
        const res = await fetch(`/api/clientes/${c.id}/contrasena-temporal`);
        const json = await res.json().catch(() => ({}));
        if (res.ok) {
          setClave(json.contrasenaTemporal);
          setVencimiento(json.vence ?? "");
        } else if (json.codigo !== "sin_clave") {
          setErrorClave(json.error ?? "No se pudo recuperar la contraseña.");
        }
      }
    }
    setCargandoAcceso(false);
  }

  function cerrarNuevo() {
    setNuevoSel(null);
    setClave("");
    setMostrar(false);
  }

  async function generarNueva() {
    if (!nuevoSel) return;
    setGenerando(true);
    setErrorClave("");
    try {
      const res = await fetch(`/api/clientes/${nuevoSel.id}/contrasena-temporal`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "No se pudo generar la contraseña. Inténtalo de nuevo.");
      setClave(json.contrasenaTemporal);
      setVencimiento(json.vence);
      setAcceso({ debe: true, vigente: true, vence: json.vence });
      setMostrar(true);
      setCopiado(false);
    } catch (e) {
      setErrorClave(e instanceof Error ? e.message : "No se pudo generar la contraseña. Inténtalo de nuevo.");
    }
    setConfirmando(false);
    setGenerando(false);
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(clave);
      setCopiado(true);
    } catch {
      setErrorClave("No se pudo copiar; anótala manualmente.");
    }
  }

  async function cerrarSesion() {
    await supabase.auth.signOut();
    router.push("/start");
    router.refresh();
  }

  useEffect(() => {
    const ahora = new Date();
    setHoy(ahora);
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
        supabase.from("clientes").select("id, nombre, apellido, correo, estatus").order("created_at", { ascending: false }),
        supabase.from("citas").select("id, fecha_hora, estado, monto, pago_estado, pago_metodo, clientes(nombre, apellido)").order("fecha_hora"),
      ]);
      if (!activo) return;
      if (p.error || c.error || ci.error) setError("No pudimos cargar tus datos. Recarga la página para intentarlo de nuevo.");
      setPerfil(p.data);
      setClientes(c.data ?? []);
      setCitas(
        ((ci.data ?? []) as unknown as FilaCita[]).map((x) => {
          const f = new Date(x.fecha_hora);
          const cl = Array.isArray(x.clientes) ? x.clientes[0] : x.clientes;
          return { id: x.id, fecha: claveDia(f), hora: hora(f), cliente: cl ? nombreCompleto(cl) : "Cliente", estado: x.estado, monto: x.monto == null ? null : Number(x.monto), pagado: x.pago_estado === "pagado", metodo: x.pago_metodo };
        })
      );
      setCargando(false);
    })();
    return () => {
      activo = false;
    };
  }, [supabase]);

  const celdas = useMemo(() => {
    if (!mes) return [];
    const inicio = (mes.getDay() + 6) % 7;
    const total = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    return [...Array(inicio).fill(null), ...Array.from({ length: total }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), i + 1))];
  }, [mes]);
  const citasDelDia = citas.filter((c) => c.fecha === dia);
  const cobradoDelDia = citasDelDia.reduce((t, c) => t + (c.pagado ? c.monto ?? 0 : 0), 0);
  const prefijoMes = mes ? `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, "0")}` : "";
  const cobradoDelMes = citas.reduce((t, c) => t + (c.pagado && c.fecha.startsWith(prefijoMes) ? c.monto ?? 0 : 0), 0);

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
        </section>

        {error && <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{error}</p>}

        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Mis clientes</h2>
              <Link href="/AddClient" className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2">
                Nuevo cliente
              </Link>
            </div>
            {cargando ? (
              <div role="status" aria-label="Cargando clientes" className="flex justify-center py-10">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
              </div>
            ) : clientes.length ? (
              <ul className="mt-4 divide-y divide-stone-200">
                {clientes.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => abrirCliente(c)} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                      <span>
                        <span className="block font-semibold">{nombreCompleto(c)}</span>
                        <span className="text-sm text-stone-500">{c.correo}</span>
                      </span>
                      {c.estatus === "nuevo" && <span className="rounded-full bg-orange-500/15 px-3 py-1 text-xs font-semibold text-stone-900">Cliente nuevo</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-stone-500">Aún no tienes clientes. Registra al primero con el botón Nuevo cliente.</p>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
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
                        {c.estado === "realizada" && " · realizada"}
                        {c.estado === "cancelada" && " · cancelada"}
                      </span>
                      {c.estado !== "cancelada" && (
                        <button
                          onClick={() => { setErrorPago(""); setLinkCopiado(false); setCitaPago(c); }}
                          className={`rounded-full px-3 py-1 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${c.pagado ? "bg-emerald-700 text-white" : "bg-orange-500/15 text-stone-900 hover:bg-orange-500/25"}`}
                        >
                          {c.pagado && c.monto != null ? `Pagado · ${dinero(c.monto)}` : "Registrar pago"}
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
                    <p className="mt-2 text-xs text-stone-500">Los pagos no son reembolsables.</p>
                  </>
                ) : (
                  <p className="text-sm text-stone-500">Para compartir un link de cobro con tus clientes, agrégalo en tu perfil (menú → Perfil).</p>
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

      {nuevoSel && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4" onClick={cerrarNuevo}>
          <div role="dialog" aria-modal="true" aria-label="Contraseña temporal" onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl">
            <div className="mb-4 flex items-start justify-between">
              <h2 className="text-xl font-semibold">Acceso de {nombreCompleto(nuevoSel)}</h2>
              <button onClick={cerrarNuevo} aria-label="Cerrar" className="rounded-lg p-1 text-stone-500 hover:text-stone-900">✕</button>
            </div>

            {cargandoAcceso ? (
              <div role="status" aria-label="Cargando" className="flex justify-center py-10">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
              </div>
            ) : acceso?.debe && acceso.vigente && clave ? (
              <div>
                <p className="text-stone-500">El cliente aún no crea su propia contraseña. Dísala para su primer ingreso; después deberá cambiarla.</p>
                <p className="mt-4 select-all rounded-xl bg-emerald-50 px-4 py-4 text-center font-mono text-2xl tracking-widest">{mostrar ? clave : "••••••••••••"}</p>
                {venceTxt && <p className="mt-2 text-sm text-stone-500">Vence el {fechaHora(venceTxt)}.</p>}
                <div className="mt-4 flex gap-2">
                  <button onClick={() => setMostrar((v) => !v)} className="flex-1 rounded-xl border border-stone-200 px-4 py-3 text-base font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                    {mostrar ? "Ocultar" : "Mostrar"}
                  </button>
                  <button onClick={copiar} className="flex-1 rounded-xl border border-stone-200 px-4 py-3 text-base font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                    {copiado ? "Copiada" : "Copiar"}
                  </button>
                </div>
              </div>
            ) : acceso?.debe && !acceso.vigente ? (
              <p className="text-stone-500">La contraseña temporal venció y el cliente ya no puede usarla. Genera una nueva para dársela.</p>
            ) : acceso?.debe ? (
              <p className="text-stone-500">La contraseña temporal sigue vigente, pero no se guardó (se creó antes de activar esta función). Si necesitas dársela al cliente, genera una nueva.</p>
            ) : acceso ? (
              <p className="text-stone-500">El cliente ya creó su propia contraseña. Falta registrar sus medidas en su ficha para completar el alta.</p>
            ) : (
              <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">No pudimos consultar el acceso de este cliente. Inténtalo de nuevo.</p>
            )}

            {errorClave && <p role="alert" className="mt-4 rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorClave}</p>}

            {!cargandoAcceso && acceso?.debe && (
              confirmando ? (
                <div className="mt-5 rounded-xl border border-stone-200 p-4">
                  <p className="text-sm">La contraseña actual dejará de funcionar. ¿Generar una nueva?</p>
                  <div className="mt-3 flex gap-2">
                    <button onClick={() => setConfirmando(false)} disabled={generando} className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold hover:border-emerald-700">Cancelar</button>
                    <button onClick={generarNueva} disabled={generando} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
                      {generando ? "Generando..." : "Sí, generar"}
                    </button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setConfirmando(true)} className="mt-5 w-full rounded-xl border border-stone-200 px-4 py-3 text-base font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                  Generar nueva contraseña temporal
                </button>
              )
            )}

            <button onClick={() => router.push(`/ClientPlan/${nuevoSel.id}`)} className="mt-3 w-full rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2">
              Abrir ficha del cliente
            </button>
          </div>
        </div>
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
                ["Clientes registrados", String(clientes.length)],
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
              <p className="mt-1 text-sm text-stone-500">Pega el link de pago de tu cuenta (Stripe, Mercado Pago, tu banco...). Lo copiarás desde cada cita para compartirlo con tu cliente.</p>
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
