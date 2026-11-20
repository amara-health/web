"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cargarPacientes } from "@/lib/pacientes";
import Ventana from "@/components/Ventana";
import { CalificarCita, EstrellasLectura } from "@/components/Estrellas";
import { Donas, TablaDatos, BotonOjo } from "@/components/Progreso";
import { COLUMNAS_MEDIDAS, COLUMNAS_MEDIDAS_CITA, resumenMedidas, type MedidasDeCita, construirMetricas, type Medidas } from "@/lib/medidas";
import { lineaItem, limpiarRecomendaciones, sumarNutrimentos, textoNutr, type ComidaDieta, type GrupoDieta } from "@/lib/dieta";
import { descargarDietaPdf, precargarPdf } from "@/lib/dietaPdf";
import { cargarFirma, progresoPdf } from "@/lib/firma";

const FRASES = [
  "Qué gusto verte de nuevo. Hoy es un buen día para cuidarte.",
  "Cada comida es una oportunidad de sentirte mejor.",
  "Tu constancia de hoy es el resultado de mañana.",
  "Vas a tu ritmo, pero vas avanzando. Sigue así.",
  "Cuidar tu alimentación es cuidar de ti. Bienvenido.",
];
const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

type Comida = { momento: string; detalle: string; nombre?: string | null; grupos?: GrupoDieta[] };
const capitalizar = (t: string) => (t ? t.charAt(0).toLocaleUpperCase("es-MX") + t.slice(1).toLocaleLowerCase("es-MX") : t);
type Dieta = { id: string; nombre: string; periodo: string; fecha: string; activa: boolean; dias: Record<string, Comida[]>; recomendaciones: string[] };
type FilaDieta = { id: string; nombre: string; estado: string; asignada_en: string; reemplazada_en: string | null; kcal: number | null; nutriologo_nombre: string; contenido: { dias?: Record<string, Comida[]>; recomendaciones?: unknown } | null };
type Cita = { id: string; cuando: Date; estado: string; pagado: boolean; monto: number | null; metodo: string | null; estrellas: number | null; comentario: string | null };
type FilaCita = { id: string; fecha_hora: string; estado: string; pago_estado: string; monto: number | null; pago_metodo: string | null; satisfaccion: number | null; satisfaccion_comentario: string | null };
const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const METODO_TXT: Record<string, string> = { efectivo: "efectivo", transferencia: "transferencia", tarjeta: "tarjeta" };

const fechaLarga = (d: Date) => d.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const horaDe = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

const Icono = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);
const ICONO_USUARIO = "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z";

const botonSec =
  "rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-900 transition hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700";

function VistaDieta({ dieta, diaInicial }: { dieta: Dieta; diaInicial: string }) {
  const [dia, setDia] = useState(diaInicial);
  const diasConComidas = DIAS.filter((d) => dieta.dias[d]?.length);
  const diasVisibles = diasConComidas.length ? diasConComidas : DIAS; // la dieta actual no incluye domingo
  const diaActivo = diasVisibles.includes(dia) ? dia : diasVisibles[0];
  const comidas = dieta.dias[diaActivo] ?? [];
  return (
    <>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-2" role="tablist">
        {diasVisibles.map((d) => (
          <button
            key={d}
            role="tab"
            aria-selected={diaActivo === d}
            onClick={() => setDia(d)}
            className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
              diaActivo === d ? "bg-emerald-700 text-white" : "border border-stone-200 text-stone-500 hover:text-stone-900"
            }`}
          >
            {d}
          </button>
        ))}
      </div>
      {comidas.length && comidas.some((c) => c.grupos?.some((g) => g.items.some((x) => x.nutr))) ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-2 text-sm text-stone-900">
          Total del día (estimado): <span className="font-semibold">{textoNutr(sumarNutrimentos(comidas as never))}</span>
        </p>
      ) : null}
      {comidas.length ? (
        <ul className="mt-3 divide-y divide-stone-200">
          {comidas.map((c) => (
            <li key={c.momento} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-6">
              <span className="w-28 shrink-0 font-semibold">{c.momento}</span>
              {c.grupos?.length ? (
                <div className="space-y-2">
                  {c.nombre && <p className="font-semibold">{c.nombre}</p>}
                  {c.grupos.map((g, gi) => (
                    <div key={gi}>
                      {g.titulo && <p className="text-sm italic text-stone-500">{g.titulo}</p>}
                      <ul className="text-stone-500">
                        {g.items.map((it, ii) => (
                          <li key={ii}>
                            - {lineaItem(it)}
                            {it.nutr && <span className="block pl-3 text-xs text-stone-500">{textoNutr(it.nutr)}</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <span className="text-stone-500">{c.detalle}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-xl bg-emerald-50 p-4 text-stone-500">Esta dieta no tiene comidas registradas para este día.</p>
      )}
      {dieta.recomendaciones.length > 0 && (
        <section className="mt-5 rounded-2xl border border-blue-200 bg-blue-50 p-5 text-blue-950">
          <h3 className="font-semibold text-blue-900">Recomendaciones para ti</h3>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5">
            {dieta.recomendaciones.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

export default function HomeClient() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [frase, setFrase] = useState("");
  const [hoy, setHoy] = useState(DIAS[0]);
  const [ahora, setAhora] = useState<Date | null>(null);
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState<null | "citas" | "dietas" | "progreso">(null);
  const [dietaSel, setDietaSel] = useState<Dieta | null>(null);
  const [datos, setDatos] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [nombre, setNombre] = useState("");
  const [nombreCompleto, setNombreCompleto] = useState("");
  const [bajandoPdf, setBajandoPdf] = useState<string | null>(null);
  const [errorPdf, setErrorPdf] = useState("");
  const [nutriologo, setNutriologo] = useState("");
  const [dietas, setDietas] = useState<Dieta[]>([]);
  const [citas, setCitas] = useState<Cita[]>([]);
  const [medidasCita, setMedidasCita] = useState<Record<string, MedidasDeCita>>({});
  const [motivo, setMotivo] = useState("");
  const [inicio, setInicio] = useState<Medidas | null>(null);
  const [actual, setActual] = useState<Medidas | null>(null);
  const [previa, setPrevia] = useState<Medidas | null>(null); // registro anterior al actual (última visita)

  async function cerrarSesion() {
    await supabase.auth.signOut();
    router.push("/start");
    router.refresh();
  }

  useEffect(() => { precargarPdf(); }, []);
  useEffect(() => {
    setFrase(FRASES[Math.floor(Math.random() * FRASES.length)]);
    setHoy(DIAS[(new Date().getDay() + 6) % 7]);
    setAhora(new Date());
    let activo = true;
    (async () => {
      // Las políticas de seguridad (RLS) hacen que solo lleguen los datos de este paciente.
      const [c, d, ci, m, n] = await Promise.all([
        // Los datos personales están cifrados: el servidor devuelve solo los del propio paciente.
        cargarPacientes().then((r) => ({ data: Object.values(r)[0] ?? null, error: null as unknown })).catch((error) => ({ data: null, error })),
        supabase.from("dietas").select("id, nombre, estado, asignada_en, reemplazada_en, kcal, nutriologo_nombre, contenido").order("asignada_en", { ascending: false }),
        supabase.from("citas").select("id, fecha_hora, estado, pago_estado, monto, pago_metodo, satisfaccion, satisfaccion_comentario").order("fecha_hora"),
        supabase.from("medidas").select(`tipo, ${COLUMNAS_MEDIDAS}`).order("created_at", { ascending: false }),
        supabase.rpc("mi_nutriologo"),
      ]);
      if (!activo) return;
      if (c.error || d.error || ci.error || m.error) setError("No pudimos cargar tu información. Recarga la página para intentarlo de nuevo.");
      setNombre(c.data?.nombre ? String(c.data.nombre).split(" ")[0] : "");
      setNombreCompleto([c.data?.nombre, c.data?.apellido].filter(Boolean).join(" ").trim());
      setMotivo(c.data?.motivo_consulta ? String(c.data.motivo_consulta) : "");
      setNutriologo(typeof n.data === "string" ? n.data : "");
      setDietas(
        ((d.data ?? []) as unknown as FilaDieta[]).map((x) => ({
          id: x.id,
          nombre: x.nombre,
          periodo: `${new Date(x.asignada_en).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}${x.reemplazada_en ? ` al ${new Date(x.reemplazada_en).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}` : " · vigente"}${x.kcal ? ` · ${x.kcal.toLocaleString("es-MX")} kcal` : ""} · ${x.nutriologo_nombre}`,
          fecha: new Date(x.asignada_en).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }),
          activa: x.estado === "actual",
          dias: x.contenido?.dias ?? {},
          recomendaciones: limpiarRecomendaciones(x.contenido?.recomendaciones),
        }))
      );
      const mc = await supabase.from("medidas").select(COLUMNAS_MEDIDAS_CITA).not("cita_id", "is", null).order("created_at", { ascending: true });
      const porCita: Record<string, MedidasDeCita> = {};
      for (const x of (mc.data ?? []) as MedidasDeCita[]) porCita[x.cita_id] = x;
      setMedidasCita(porCita);
      setCitas(((ci.data ?? []) as FilaCita[]).map((x) => ({ id: x.id, cuando: new Date(x.fecha_hora), estado: x.estado, pagado: x.pago_estado === "pagado", monto: x.monto == null ? null : Number(x.monto), metodo: x.pago_metodo, estrellas: x.satisfaccion, comentario: x.satisfaccion_comentario })));
      const filas = (m.data ?? []) as unknown as Medidas[];
      setInicio(filas.find((x) => x.tipo === "inicio") ?? null);
      setActual(filas.find((x) => x.tipo === "actual") ?? null);
      setPrevia(filas.length > 1 ? filas[1] : null); // filas va de la más reciente a la más antigua
      setCargando(false);
    })();
    return () => {
      activo = false;
    };
  }, [supabase]);

  // El PDF se genera en el navegador con la dieta que el paciente ya tiene cargada.
  async function descargarPdf(d: Dieta) {
    setErrorPdf("");
    setBajandoPdf(d.id);
    try {
      await descargarDietaPdf(d.dias as unknown as Record<string, ComidaDieta[]>, { cliente: nombreCompleto || nombre || "Paciente", fecha: d.fecha, recomendaciones: d.recomendaciones, progreso: progresoPdf(inicio, actual, previa), nutriologo: await cargarFirma(supabase) });
    } catch {
      setErrorPdf("No pudimos generar el PDF. Inténtalo de nuevo.");
    }
    setBajandoPdf(null);
  }
  const textoPdf = (d: Dieta) => (bajandoPdf === d.id ? "Generando..." : "Descargar PDF");

  const cerrar = () => {
    setModal(null);
    setDietaSel(null);
    setDatos(false);
  };
  // El paciente califica una cita concluida, una sola vez. La función de la base de datos valida que sea suya.
  const [abierta, setAbierta] = useState<string | null>(null); // cita (no la última) con el formulario de calificación abierto
  const [gracias, setGracias] = useState(false);
  useEffect(() => {
    if (!gracias) return;
    const t = setTimeout(() => setGracias(false), 5000);
    return () => clearTimeout(t);
  }, [gracias]);
  async function calificar(citaId: string, estrellas: number, comentario: string): Promise<string | null> {
    const { error } = await supabase.rpc("calificar_cita", { p_cita_id: citaId, p_estrellas: estrellas, p_comentario: comentario || null });
    if (error) return /ya fue calificada/i.test(error.message) ? "Esta cita ya fue calificada." : "No pudimos guardar tu calificación. Inténtalo de nuevo.";
    setCitas((l) => l.map((x) => (x.id === citaId ? { ...x, estrellas, comentario: comentario || null } : x)));
    setAbierta(null);
    setGracias(true);
    return null;
  }
  const activa = dietas.find((d) => d.activa);
  const proxima = ahora ? citas.find((c) => (c.estado === "programada" || c.estado === "en_proceso") && c.cuando >= ahora) : undefined;
  const anteriores = ahora ? citas.filter((c) => c !== proxima && (c.cuando < ahora || c.estado !== "programada")).reverse() : [];
  const metricas = construirMetricas(inicio, actual);
  // Citas concluidas que el paciente aún no califica, de la más reciente a la más antigua.
  const porCalificar = citas.filter((c) => c.estado === "concluida" && !c.estrellas).reverse();

  const spinner = (
    <div role="status" aria-label="Cargando" className="flex justify-center py-10">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
    </div>
  );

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
              className="rounded-full border border-stone-200 p-2 text-stone-900 hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              <Icono d={ICONO_USUARIO} />
            </button>
            {menu && (
              <div role="menu" className="absolute right-0 z-10 mt-2 w-44 rounded-xl border border-stone-200 bg-white p-1 shadow-lg">
                <Link href="/ProfileClient" role="menuitem" className="block rounded-lg px-3 py-2 text-sm hover:bg-emerald-50">Perfil</Link>
                <button role="menuitem" onClick={cerrarSesion} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50">Cerrar sesión</button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8">
        <section className="relative isolate overflow-hidden rounded-2xl bg-emerald-700 px-6 py-10 text-white shadow-sm md:px-10">
          <div aria-hidden className="absolute -right-10 -top-10 -z-10 h-44 w-44 rounded-full bg-white/10" />
          <div aria-hidden className="absolute bottom-4 right-24 -z-10 h-16 w-16 rotate-12 rounded-2xl bg-white/10" />
          <h1 className="text-3xl font-semibold md:text-4xl">{nombre ? `Hola, ${capitalizar(nombre)}` : "Hola"}</h1>
          <p className="mt-3 min-h-[3rem] max-w-xl text-lg text-emerald-50">{frase}</p>
        </section>

        {error && <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{error}</p>}

        {gracias && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">¡Gracias por calificar tu cita! Tu opinión ayuda a mejorar tu atención.</p>}

        {!cargando && porCalificar.length > 0 && (
          <section aria-labelledby="titulo-por-calificar" className="rounded-2xl border border-orange-200 bg-orange-50 p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-500 text-xl text-white">★</span>
              <div>
                <h2 id="titulo-por-calificar" className="text-xl font-semibold">
                  {porCalificar.length === 1 ? "Tienes 1 cita por calificar" : `Tienes ${porCalificar.length} citas por calificar`}
                </h2>
                <p className="mt-0.5 text-sm text-stone-500">Cuéntanos qué tan satisfecho quedaste. Solo toma unos segundos.</p>
              </div>
            </div>
            <div className="mt-4 rounded-xl bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Tu última cita</p>
              <p className="font-semibold">{fechaLarga(porCalificar[0].cuando)} · {horaDe(porCalificar[0].cuando)}</p>
              <p className="text-sm text-stone-500">{nutriologo || "Tu nutriólogo"}</p>
              <CalificarCita key={porCalificar[0].id} onEnviar={(n, t) => calificar(porCalificar[0].id, n, t)} />
            </div>
            {porCalificar.length > 1 && (
              <div className="mt-4">
                <h3 className="text-sm font-semibold">Citas anteriores pendientes</h3>
                <ul className="mt-2 space-y-2">
                  {porCalificar.slice(1).map((c) => (
                    <li key={c.id} className="rounded-xl bg-white p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium">{fechaLarga(c.cuando)} · {horaDe(c.cuando)}</span>
                        <button
                          type="button"
                          onClick={() => setAbierta((a) => (a === c.id ? null : c.id))}
                          aria-expanded={abierta === c.id}
                          className="rounded-xl border border-orange-300 px-3 py-1.5 text-sm font-semibold text-orange-700 hover:bg-orange-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                        >
                          {abierta === c.id ? "Cerrar" : "Calificar"}
                        </button>
                      </div>
                      {abierta === c.id && <CalificarCita key={c.id} onEnviar={(n, t) => calificar(c.id, n, t)} />}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        <div className="grid gap-6 md:grid-cols-3">
          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm md:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Mi dieta de la semana</h2>
              <div className="flex flex-wrap gap-2">
                {activa && (
                  <button onClick={() => descargarPdf(activa)} disabled={bajandoPdf !== null} className={`${botonSec} disabled:opacity-60`}>{textoPdf(activa)}</button>
                )}
                <button onClick={() => setModal("dietas")} className={botonSec}>Ver mis dietas</button>
              </div>
            </div>
            {errorPdf && <p role="alert" className="mt-3 rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorPdf}</p>}
            {cargando ? (
              spinner
            ) : activa ? (
              <VistaDieta dieta={activa} diaInicial={hoy} key={hoy} />
            ) : (
              <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-stone-500">Tu nutriólogo aún no te asigna una dieta. Aparecerá aquí cuando esté lista.</p>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold">Mi próxima cita</h2>
            {cargando ? (
              spinner
            ) : proxima ? (
              <dl className="mt-4 space-y-3">
                {[["Fecha", fechaLarga(proxima.cuando)], ["Hora", horaDe(proxima.cuando)], ["Nutriólogo", nutriologo || "—"]].map(([t, v]) => (
                  <div key={t}>
                    <dt className="text-sm text-stone-500">{t}</dt>
                    <dd className="font-semibold">{v}</dd>
                  </div>
                ))}
                <div>
                  <dt className="text-sm text-stone-500">Pago</dt>
                  <dd className="font-semibold">{proxima.pagado && proxima.monto != null ? `Pagado · ${dinero(proxima.monto)}` : "Pendiente"}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-stone-500">No tienes una cita programada. Tu nutriólogo la agendará en tu próxima consulta.</p>
            )}
            <button onClick={() => setModal("citas")} className="mt-4 text-sm font-medium text-stone-500 underline-offset-4 hover:text-stone-900 hover:underline">
              Ver historial de citas
            </button>
          </section>
        </div>

        <section className="relative isolate overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-100 p-6 text-stone-900 shadow-sm md:flex md:items-center md:justify-between md:px-10">
          <div aria-hidden className="absolute -bottom-8 left-1/3 -z-10 h-32 w-32 rounded-full bg-emerald-200/70" />
          <div aria-hidden className="absolute -top-6 right-1/4 -z-10 h-14 w-14 rotate-12 rounded-2xl bg-white/50" />
          <div>
            <h2 className="text-2xl font-semibold">Mira cuánto has avanzado</h2>
            <p className="mt-1 max-w-md">Compara tus medidas de hoy con las de tu primera consulta.</p>
          </div>
          <button onClick={() => setModal("progreso")} className="mt-4 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 md:mt-0">
            Ver mi progreso
          </button>
        </section>
      </main>

      {modal === "citas" && (
        <Ventana titulo="Historial de citas" onClose={cerrar}>
          {anteriores.length ? (
            <ul className="divide-y divide-stone-200">
              {anteriores.map((c) => (
                <li key={c.id} className="py-3">
                  <p className="font-semibold">{fechaLarga(c.cuando)} · {horaDe(c.cuando)}</p>
                  <p className="text-sm text-stone-500">
                    {nutriologo || "Tu nutriólogo"}
                    {c.estado === "cancelada" && " · cancelada"}
                    {c.estado === "concluida" && " · concluida"}{c.estado === "en_proceso" && " · en proceso"}
                  </p>
                  {medidasCita[c.id] && resumenMedidas(medidasCita[c.id]) && (
                    <p className="text-sm text-stone-500">
                      {resumenMedidas(medidasCita[c.id])}
                      {medidasCita[c.id].sin_cambios && <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs">sin cambios</span>}
                    </p>
                  )}
                  {c.estado === "concluida" && (c.estrellas ? (
                    <div className="mt-1">
                      <EstrellasLectura valor={c.estrellas} />
                      {c.comentario && <p className="text-sm text-stone-500">“{c.comentario}”</p>}
                    </div>
                  ) : (
                    <CalificarCita onEnviar={(n, t) => calificar(c.id, n, t)} />
                  ))}
                  {c.estado !== "cancelada" && (
                    <p className="mt-1 text-sm">
                      {c.pagado && c.monto != null ? (
                        <span className="font-medium text-emerald-700">Pagado: {dinero(c.monto)}{c.metodo ? ` · ${METODO_TXT[c.metodo] ?? c.metodo}` : ""}</span>
                      ) : (
                        <span className="text-stone-500">Pago pendiente</span>
                      )}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl bg-emerald-50 p-4 text-stone-500">Todavía no tienes citas anteriores.</p>
          )}
        </Ventana>
      )}

      {modal === "dietas" && (
        <Ventana titulo={dietaSel ? dietaSel.nombre : "Mis dietas"} onClose={cerrar}>
          {dietaSel ? (
            <>
              <button onClick={() => setDietaSel(null)} className="text-sm font-medium text-emerald-700 hover:underline">Volver a mis dietas</button>
              <p className="mt-2 text-sm text-stone-500">{dietaSel.periodo}</p>
              <button onClick={() => descargarPdf(dietaSel)} disabled={bajandoPdf !== null} className={`${botonSec} mt-3 disabled:opacity-60`}>{textoPdf(dietaSel)}</button>
              {errorPdf && <p role="alert" className="mt-3 rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorPdf}</p>}
              <VistaDieta dieta={dietaSel} diaInicial={DIAS[0]} />
            </>
          ) : dietas.length ? (
            <>
            {errorPdf && <p role="alert" className="mb-3 rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{errorPdf}</p>}
            <ul className="space-y-2">
              {dietas.map((d) => (
                <li key={d.id} className="flex items-stretch gap-2">
                  <button onClick={() => setDietaSel(d)} className="flex min-w-0 flex-1 items-center justify-between rounded-xl border border-stone-200 p-4 text-left hover:border-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                    <span>
                      <span className="block font-semibold">{d.nombre}</span>
                      <span className="text-sm text-stone-500">{d.periodo}</span>
                    </span>
                    {d.activa && <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Actual</span>}
                  </button>
                  <button onClick={() => descargarPdf(d)} disabled={bajandoPdf !== null} aria-label={`Descargar PDF de ${d.nombre}`} className={`${botonSec} shrink-0 disabled:opacity-60`}>{textoPdf(d)}</button>
                </li>
              ))}
            </ul>
            </>
          ) : (
            <p className="rounded-xl bg-emerald-50 p-4 text-stone-500">Todavía no tienes dietas asignadas.</p>
          )}
        </Ventana>
      )}

      {modal === "progreso" && (
        <>
          <Ventana titulo="Mi progreso" onClose={cerrar}>
            <div className="mb-5 rounded-xl bg-emerald-50 p-4">
              <p className="text-sm text-stone-500">Motivo de consulta</p>
              <p className="mt-1">{motivo || "—"}</p>
            </div>
            <p className="mb-4 text-sm text-stone-500">Cambio entre tu primera consulta y tus medidas actuales.</p>
            <div className="pb-14">
              <Donas metricas={metricas} />
            </div>
          </Ventana>
          <BotonOjo visible={datos} onClick={() => setDatos((v) => !v)} />
          {datos && (
            <Ventana titulo="Datos de inicio y actuales" onClose={() => setDatos(false)} z="z-[60]">
              <TablaDatos metricas={metricas} />
            </Ventana>
          )}
        </>
      )}
    </div>
  );
}
