"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cargarPacientes } from "@/lib/pacientes";

type Paciente = { id: string; nombre: string; apellido: string; correo: string; estatus: string };
type Acceso = { debe: boolean; vigente: boolean; vence: string | null };
const nombreCompleto = (c: { nombre: string; apellido?: string | null }) => `${c.nombre} ${c.apellido ?? ""}`.trim();
const quitarAcentos = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const fechaHora = (s: string) => new Date(s).toLocaleString("es-MX", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export default function MisPacientes() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [busqueda, setBusqueda] = useState("");

  // Paciente nuevo: modal con su contraseña temporal (cifrada en el servidor) y su estado de acceso.
  const [nuevoSel, setNuevoSel] = useState<Paciente | null>(null);
  const [acceso, setAcceso] = useState<Acceso | null>(null);
  const [cargandoAcceso, setCargandoAcceso] = useState(false);
  const [clave, setClave] = useState("");
  const [vencimiento, setVencimiento] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [errorClave, setErrorClave] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [avisoCorreo, setAvisoCorreo] = useState("");

  const venceTxt = vencimiento || acceso?.vence || "";

  async function abrirPaciente(c: Paciente) {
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

  async function reenviar() {
    if (!nuevoSel) return;
    setReenviando(true);
    setAvisoCorreo("");
    setErrorClave("");
    const res = await fetch(`/api/clientes/${nuevoSel.id}/reenviar-acceso`, { method: "POST" }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    setReenviando(false);
    if (res?.ok) setAvisoCorreo(`Correo enviado a ${json.correo}.`);
    else setErrorClave(json.error ?? "No se pudo enviar el correo. Revisa tu conexión.");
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

  useEffect(() => {
    let activo = true;
    (async () => {
      // Las políticas de seguridad (RLS) hacen que solo lleguen los pacientes de este nutriólogo.
      // Los datos personales están cifrados: la lista (ordenada por alta) se arma con lo que descifra el servidor.
      const { data, error } = await supabase.from("clientes").select("id").order("created_at", { ascending: false });
      let lista: Paciente[] = [];
      try {
        const datos = await cargarPacientes();
        lista = ((data ?? []) as { id: string }[]).flatMap((f) => (datos[f.id] ? [{ id: f.id, nombre: datos[f.id].nombre, apellido: datos[f.id].apellido, correo: datos[f.id].correo, estatus: datos[f.id].estatus }] : []));
      } catch {
        if (activo) setError("No pudimos cargar tus pacientes. Recarga la página para intentarlo de nuevo.");
      }
      if (!activo) return;
      if (error) setError("No pudimos cargar tus pacientes. Recarga la página para intentarlo de nuevo.");
      setPacientes(lista);
      setCargando(false);
    })();
    return () => {
      activo = false;
    };
  }, [supabase]);

  const filtro = quitarAcentos(busqueda.trim());
  const visibles = filtro ? pacientes.filter((p) => quitarAcentos(`${nombreCompleto(p)} ${p.correo}`).includes(filtro)) : pacientes;

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link href="/HomeNutri" className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
            ← Volver al inicio
          </Link>
          <span className="text-xl font-semibold text-emerald-700">Amara</span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold">Mis pacientes</h1>
            <p className="mt-1 text-stone-500">{cargando ? "Cargando..." : `${pacientes.length} ${pacientes.length === 1 ? "paciente" : "pacientes"}`}</p>
          </div>
          <Link href="/AddClient" className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2">
            Nuevo paciente
          </Link>
        </div>

        {error && <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{error}</p>}

        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <label htmlFor="busqueda" className="mb-1 block text-sm font-medium">Buscar paciente</label>
          <input
            id="busqueda"
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Nombre o correo"
            className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
          />

          {cargando ? (
            <div role="status" aria-label="Cargando pacientes" className="flex justify-center py-10">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
            </div>
          ) : visibles.length ? (
            <ul className="mt-4 divide-y divide-stone-200">
              {visibles.map((c) => (
                <li key={c.id}>
                  <button onClick={() => abrirPaciente(c)} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                    <span>
                      <span className="block font-semibold">{nombreCompleto(c)}</span>
                      <span className="text-sm text-stone-500">{c.correo}</span>
                    </span>
                    <span className="group/estatus relative shrink-0">
                      {c.estatus === "nuevo" ? (
                        <span className="rounded-full bg-orange-500/15 px-3 py-1 text-xs font-semibold text-stone-900">Paciente nuevo</span>
                      ) : (
                        <span className="rounded-full bg-emerald-600/15 px-3 py-1 text-xs font-semibold text-stone-900">Paciente activo</span>
                      )}
                      <span role="tooltip" className="pointer-events-none invisible absolute right-0 top-full z-20 mt-2 w-64 rounded-xl bg-stone-900 p-3 text-left text-xs font-normal leading-relaxed text-white opacity-0 shadow-lg transition group-hover/estatus:visible group-hover/estatus:opacity-100">
                        {c.estatus === "nuevo" ? (
                          <>
                            <span className="block font-semibold">Paciente nuevo</span>
                            Su alta aún no está completa: todavía no tiene sus medidas de inicio. Se vuelve paciente activo al registrar sus medidas en Progreso.
                          </>
                        ) : (
                          <>
                            <span className="block font-semibold">Paciente activo</span>
                            Ya completó su alta: tiene sus medidas de inicio registradas y puedes darle seguimiento, citas y dietas.
                          </>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-stone-500">
              {pacientes.length ? "No encontramos pacientes con esa búsqueda." : "Aún no tienes pacientes. Registra al primero con el botón Nuevo paciente."}
            </p>
          )}
        </section>
      </main>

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
                <p className="text-stone-500">El paciente aún no crea su propia contraseña. Dísela para su primer ingreso; después deberá cambiarla.</p>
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
              <p className="text-stone-500">La contraseña temporal venció y el paciente ya no puede usarla. Genera una nueva para dársela.</p>
            ) : acceso?.debe && !acceso.vence ? (
              <div>
                <p className="text-stone-500">Este paciente recibió un correo para crear su contraseña y aún no lo ha hecho. Si no le llegó, reenvíalo o genera una contraseña temporal.</p>
                <button onClick={reenviar} disabled={reenviando} className="mt-4 w-full rounded-xl border border-stone-200 px-4 py-3 text-base font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 disabled:opacity-60">
                  {reenviando ? "Enviando..." : "Reenviar correo"}
                </button>
                {avisoCorreo && <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm">{avisoCorreo}</p>}
              </div>
            ) : acceso?.debe ? (
              <p className="text-stone-500">La contraseña temporal sigue vigente, pero no se guardó (se creó antes de activar esta función). Si necesitas dársela al paciente, genera una nueva.</p>
            ) : acceso ? (
              <p className="text-stone-500">El paciente ya creó su propia contraseña. Falta registrar sus medidas en su ficha para completar el alta.</p>
            ) : (
              <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">No pudimos consultar el acceso de este paciente. Inténtalo de nuevo.</p>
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
              Abrir ficha del paciente
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
