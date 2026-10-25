"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Modal = null | "info" | "cita" | "dieta" | "progreso";

// TODO: reemplazar los datos de ejemplo por consultas a Supabase (todo filtrado por el nutriólogo en sesión).
const CLIENTE = { nombre: "Cliente de ejemplo", correo: "cliente@ejemplo.com", nuevo: false };
const INFO_INICIAL: Record<string, string> = {
  nombre: CLIENTE.nombre,
  correo: CLIENTE.correo,
  telefono: "",
  fecha_de_nacimiento: "",
  genero: "",
  estado_civil: "",
  motivo_de_consulta: "",
};
const INFO_CAMPOS: [string, string, string][] = [
  ["nombre", "Nombre", "text"],
  ["correo", "Correo electrónico", "email"],
  ["telefono", "Teléfono", "tel"],
  ["fecha_de_nacimiento", "Fecha de nacimiento", "date"],
  ["genero", "Género", "text"],
  ["estado_civil", "Estado civil", "text"],
  ["motivo_de_consulta", "Motivo de consulta", "text"],
];
const DIETAS_PASADAS = [
  { id: "1", nombre: "Plan semanal 1", periodo: "Hace 2 semanas" },
  { id: "2", nombre: "Plan semanal 2", periodo: "Hace 3 semanas" },
];
const DIETAS_GEMINI = [
  { id: "a", nombre: "Opción A", resumen: "Resumen de la dieta generada por Gemini" },
  { id: "b", nombre: "Opción B", resumen: "Resumen de la dieta generada por Gemini" },
  { id: "c", nombre: "Opción C", resumen: "Resumen de la dieta generada por Gemini" },
];
const ANTRO: [string, string][] = [
  ["Circunferencia de muñeca", "cm"], ["Complexión", ""], ["Talla", "cm"], ["Edad", "años"], ["C. cintura", "cm"], ["C. cadera", "cm"],
  ["C. abdomen", "cm"], ["C. pierna", "cm"], ["C. pantorrilla", "cm"], ["CMB", "cm"], ["PCT", "mm"], ["PCB", "mm"], ["PCSE", "mm"],
  ["PCSI", "mm"], ["Grasa", "%"], ["Agua", "%"], ["Peso", "kg"], ["IMC", ""], ["M. muscular", "kg"], ["M. muscular", "%"], ["Grasa", "kg"],
];
const METRICAS = [
  { n: "Peso", u: "kg", ini: 82, act: 78.5, mejor: "baja" },
  { n: "Grasa", u: "%", ini: 31, act: 27.4, mejor: "baja" },
  { n: "IMC", u: "", ini: 28.4, act: 27.2, mejor: "baja" },
  { n: "Cintura", u: "cm", ini: 96, act: 90, mejor: "baja" },
  { n: "Masa muscular", u: "kg", ini: 30, act: 31.2, mejor: "sube" },
  { n: "Agua", u: "%", ini: 49, act: 51, mejor: "sube" },
];

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";
const botonPrincipal =
  "rounded-xl bg-emerald-700 px-5 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-50";
const botonSec =
  "rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-semibold transition hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700";

const Icono = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);
const OJO = "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z";
const OJO_OCULTO = "M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.6C3.9 9.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2";

function Ventana({ titulo, onClose, ancho = "max-w-lg", z = "z-50", children }: { titulo: string; onClose: () => void; ancho?: string; z?: string; children: ReactNode }) {
  return (
    <div className={`fixed inset-0 ${z} flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4`} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()} className={`max-h-[90vh] w-full ${ancho} overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl`}>
        <div className="mb-4 flex items-start justify-between">
          <h2 className="text-xl font-semibold">{titulo}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1 text-stone-500 hover:text-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Dona({ m }: { m: (typeof METRICAS)[number] }) {
  const delta = m.act - m.ini;
  const pct = (delta / m.ini) * 100;
  const bien = (m.mejor === "baja") === delta < 0;
  const r = 34;
  const c = 2 * Math.PI * r;
  const lleno = Math.max(Math.min(Math.abs(pct), 100), 2);
  return (
    <div className="flex flex-col items-center rounded-2xl border border-stone-200 p-3 text-center">
      <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" className="stroke-stone-100" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(lleno / 100) * c} ${c}`} className={bien ? "stroke-emerald-700" : "stroke-orange-500"} />
      </svg>
      <p className="mt-2 text-sm font-semibold">{m.n}</p>
      <p className="text-sm text-stone-500">{delta > 0 ? "+" : ""}{delta.toFixed(1)} {m.u} ({pct.toFixed(1)}%)</p>
    </div>
  );
}

export default function ClientPlan() {
  const router = useRouter();
  const [modal, setModal] = useState<Modal>(null);
  const [aviso, setAviso] = useState("");
  const [cargandoInfo, setCargandoInfo] = useState(false);
  const [msgInfo, setMsgInfo] = useState("");
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [errorCita, setErrorCita] = useState("");
  const [dietaSel, setDietaSel] = useState("");
  const [cargandoDietas, setCargandoDietas] = useState(false);
  const [verDatos, setVerDatos] = useState(false);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(""), 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  function abrir(m: Exclude<Modal, null>) {
    setModal(m);
    setMsgInfo("");
    setErrorCita("");
    setConfirmarBorrado(false);
    setDietaSel("");
    if (m === "info") {
      setCargandoInfo(true);
      setTimeout(() => setCargandoInfo(false), 600); // TODO: cargar los datos reales del cliente
    }
    if (m === "dieta") {
      setCargandoDietas(true);
      setTimeout(() => setCargandoDietas(false), 800); // TODO: llamar a la ruta de API que usa Gemini (solo servidor)
    }
  }
  const cerrar = () => {
    setModal(null);
    setVerDatos(false);
  };

  function guardarInfo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const cambio = INFO_CAMPOS.some(([k]) => String(f.get(k) ?? "") !== INFO_INICIAL[k]);
    if (!cambio) return setMsgInfo("Aún no has hecho ningún cambio.");
    // TODO: update en Supabase
    cerrar();
    setAviso("Datos guardados");
  }

  function guardarCita(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const fecha = String(f.get("fecha"));
    const hora = String(f.get("hora"));
    if (!fecha || !hora) return setErrorCita("Selecciona la fecha y la hora.");
    if (new Date(`${fecha}T${hora}`) < new Date()) return setErrorCita("La cita no puede ser en una fecha u hora pasada.");
    // TODO: insert en Supabase
    cerrar();
    setAviso("Cita creada con éxito");
  }

  function asignarDieta() {
    // TODO: guardar la dieta elegida (dietaSel) para el cliente
    cerrar();
    setAviso("Dieta asignada");
  }

  function actualizarProgreso(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // TODO: guardar un nuevo registro de "datos actuales"
    cerrar();
    setAviso("Información actualizada");
  }

  function eliminarCliente() {
    // TODO: delete en Supabase
    router.push("/HomeNutri");
  }

  const hoy = new Date().toISOString().slice(0, 10);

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
          <h1 className="text-3xl font-semibold">{CLIENTE.nombre}</h1>
          <p className="mt-1 text-emerald-50">{CLIENTE.correo}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {([["info", "Información"], ["cita", "Nueva cita"], ["progreso", "Progreso"]] as const).map(([k, t]) => (
              <button key={k} onClick={() => abrir(k)} className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-700">
                {t}
              </button>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold">Vamos a asignar una nueva dieta</h2>
            <p className="mt-1 text-stone-500">Genera opciones semanales a partir de los datos de tu cliente.</p>
          </div>
          <button onClick={() => abrir("dieta")} className={botonPrincipal}>Asignar dieta</button>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold">Dietas anteriores</h2>
          {DIETAS_PASADAS.length ? (
            <ul className="mt-3 divide-y divide-stone-200">
              {DIETAS_PASADAS.map((d) => (
                <li key={d.id} className="flex justify-between py-3">
                  <span className="font-semibold">{d.nombre}</span>
                  <span className="text-stone-500">{d.periodo}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-xl bg-emerald-50 p-4 text-stone-500">Este cliente aún no tiene dietas anteriores.</p>
          )}
        </section>
      </main>

      {aviso && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-xl bg-stone-900 px-5 py-3 text-sm font-medium text-white shadow-lg">{aviso}</div>
      )}

      {modal === "info" && (
        <Ventana titulo="Información del cliente" onClose={cerrar}>
          {cargandoInfo ? (
            <div role="status" aria-label="Cargando" className="flex justify-center py-16">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
            </div>
          ) : confirmarBorrado ? (
            <div className="space-y-4">
              <p>¿Eliminar a <strong>{CLIENTE.nombre}</strong>? Se borrarán sus datos, citas y dietas, y no se puede deshacer.</p>
              <div className="flex gap-2">
                <button onClick={() => setConfirmarBorrado(false)} className={botonSec}>Cancelar</button>
                <button onClick={eliminarCliente} className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-stone-900 hover:bg-orange-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2">Sí, eliminar</button>
              </div>
            </div>
          ) : (
            <form onSubmit={guardarInfo} className="space-y-4">
              {INFO_CAMPOS.map(([k, etiqueta, tipo]) => (
                <div key={k}>
                  <label htmlFor={k} className="mb-1 block text-sm font-medium">{etiqueta}</label>
                  <input id={k} name={k} type={tipo} defaultValue={INFO_INICIAL[k]} className={inputClase} />
                </div>
              ))}
              {msgInfo && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm">{msgInfo}</p>}
              <button type="submit" className={`${botonPrincipal} w-full`}>Guardar datos</button>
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
              <input id="fecha" name="fecha" type="date" min={hoy} required className={inputClase} />
            </div>
            <div>
              <label htmlFor="hora" className="mb-1 block text-sm font-medium">Hora</label>
              <input id="hora" name="hora" type="time" required className={inputClase} />
            </div>
            {errorCita && <p role="alert" className="rounded-xl bg-orange-50 px-4 py-3 text-sm">{errorCita}</p>}
            <button type="submit" className={`${botonPrincipal} w-full`}>Guardar</button>
          </form>
        </Ventana>
      )}

      {modal === "dieta" && (
        <Ventana titulo="Nueva dieta" onClose={cerrar}>
          {cargandoDietas ? (
            <div role="status" className="py-12 text-center text-stone-500">
              <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
              Generando opciones...
            </div>
          ) : (
            <fieldset>
              <legend className="mb-3 text-stone-500">Elige una de las 3 opciones semanales:</legend>
              <div className="space-y-2">
                {DIETAS_GEMINI.map((d) => (
                  <label key={d.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${dietaSel === d.id ? "border-emerald-700 bg-emerald-50" : "border-stone-200"}`}>
                    <input type="radio" name="dieta" value={d.id} checked={dietaSel === d.id} onChange={() => setDietaSel(d.id)} className="mt-1 h-4 w-4 accent-emerald-700" />
                    <span>
                      <span className="block font-semibold">{d.nombre}</span>
                      <span className="text-sm text-stone-500">{d.resumen}</span>
                    </span>
                  </label>
                ))}
              </div>
              <button onClick={asignarDieta} disabled={!dietaSel} className={`${botonPrincipal} mt-5 w-full`}>Asignar</button>
            </fieldset>
          )}
        </Ventana>
      )}

      {modal === "progreso" && (
        <>
          <Ventana titulo="Progreso del cliente" onClose={cerrar} ancho="max-w-4xl">
            <div className="grid gap-8 pb-12 md:grid-cols-2">
              <div>
                <h3 className="mb-3 font-semibold">Cambio desde la primera consulta</h3>
                <div className="grid grid-cols-2 gap-3">{METRICAS.map((m) => <Dona key={m.n} m={m} />)}</div>
              </div>
              <form onSubmit={actualizarProgreso}>
                <h3 className="mb-3 font-semibold">Datos actuales</h3>
                <div className="grid grid-cols-2 gap-3">
                  {ANTRO.map(([n, u], i) => (
                    <div key={i}>
                      <label htmlFor={`antro${i}`} className="mb-1 block text-xs font-medium text-stone-500">{n}{u && ` (${u})`}</label>
                      <input id={`antro${i}`} name={`antro${i}`} type="number" step="any" min="0" required className={inputClase} />
                    </div>
                  ))}
                </div>
                <button type="submit" className={`${botonPrincipal} mt-5 w-full`}>Actualizar</button>
              </form>
            </div>
          </Ventana>
          <button onClick={() => setVerDatos((v) => !v)} aria-label={verDatos ? "Ocultar datos" : "Ver datos"} className="fixed bottom-6 right-6 z-[70] rounded-full bg-stone-900 p-4 text-white shadow-lg hover:bg-stone-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2">
            <Icono d={verDatos ? OJO : OJO_OCULTO} />
          </button>
          {verDatos && (
            <Ventana titulo="Datos de inicio y actuales" onClose={() => setVerDatos(false)} z="z-[60]">
              <table className="w-full text-left text-sm">
                <thead className="text-stone-500">
                  <tr><th className="py-2 font-medium">Medida</th><th className="py-2 font-medium">Inicio</th><th className="py-2 font-medium">Actual</th></tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {METRICAS.map((m) => (
                    <tr key={m.n}><td className="py-2 font-semibold">{m.n}</td><td className="py-2">{m.ini} {m.u}</td><td className="py-2">{m.act} {m.u}</td></tr>
                  ))}
                </tbody>
              </table>
            </Ventana>
          )}
        </>
      )}
    </div>
  );
}
