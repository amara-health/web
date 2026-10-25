"use client";

import { useEffect, useState, ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const FRASES = [
  "Qué gusto verte de nuevo. Hoy es un buen día para cuidarte.",
  "Cada comida es una oportunidad de sentirte mejor.",
  "Tu constancia de hoy es el resultado de mañana.",
  "Vas a tu ritmo, pero vas avanzando. Sigue así.",
  "Cuidar tu alimentación es cuidar de ti. Bienvenido.",
];
const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

type Comida = { momento: string; detalle: string };
type Dieta = { id: string; nombre: string; periodo: string; activa: boolean; dias: Record<string, Comida[]> };

const semana = (): Record<string, Comida[]> =>
  Object.fromEntries(
    DIAS.map((d) => [d, ["Desayuno", "Colación", "Comida", "Cena"].map((m) => ({ momento: m, detalle: "Por definir" }))])
  );

// TODO: reemplazar todos estos datos de ejemplo por consultas a Supabase.
const cliente = { nombre: "Cliente" };
const DIETAS: Dieta[] = [
  { id: "1", nombre: "Plan semanal actual", periodo: "Semana en curso", activa: true, dias: semana() },
  { id: "2", nombre: "Plan anterior", periodo: "Semana pasada", activa: false, dias: semana() },
];
const proximaCita: { fecha: string; hora: string; nutriologo: string } | null = null;
const CITAS_ANTERIORES: { fecha: string; nutriologo: string }[] = [];
const METRICAS = [
  { n: "Peso", u: "kg", ini: 82, act: 78.5, mejor: "baja" },
  { n: "Grasa", u: "%", ini: 31, act: 27.4, mejor: "baja" },
  { n: "IMC", u: "", ini: 28.4, act: 27.2, mejor: "baja" },
  { n: "Cintura", u: "cm", ini: 96, act: 90, mejor: "baja" },
  { n: "Masa muscular", u: "kg", ini: 30, act: 31.2, mejor: "sube" },
  { n: "Agua", u: "%", ini: 49, act: 51, mejor: "sube" },
];

const Icono = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);
const ICONO_USUARIO = "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z";
const ICONO_OJO = "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z";
const ICONO_OJO_OCULTO = "M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.6C3.9 9.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2";

const botonSec =
  "rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-900 transition hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700";

function Modal({ titulo, onClose, z = "z-50", children }: { titulo: string; onClose: () => void; z?: string; children: ReactNode }) {
  return (
    <div className={`fixed inset-0 ${z} flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4`} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl"
      >
        <div className="mb-4 flex items-start justify-between">
          <h2 className="text-xl font-semibold">{titulo}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1 text-stone-500 hover:text-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function VistaDieta({ dieta, diaInicial }: { dieta: Dieta; diaInicial: string }) {
  const [dia, setDia] = useState(diaInicial);
  return (
    <>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-2" role="tablist">
        {DIAS.map((d) => (
          <button
            key={d}
            role="tab"
            aria-selected={dia === d}
            onClick={() => setDia(d)}
            className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
              dia === d ? "bg-emerald-700 text-white" : "border border-stone-200 text-stone-500 hover:text-stone-900"
            }`}
          >
            {d}
          </button>
        ))}
      </div>
      <ul className="mt-3 divide-y divide-stone-200">
        {dieta.dias[dia].map((c) => (
          <li key={c.momento} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-6">
            <span className="w-28 shrink-0 font-semibold">{c.momento}</span>
            <span className="text-stone-500">{c.detalle}</span>
          </li>
        ))}
      </ul>
    </>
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
      <p className="text-sm text-stone-500">
        {delta > 0 ? "+" : ""}
        {delta.toFixed(1)} {m.u} ({pct.toFixed(1)}%)
      </p>
    </div>
  );
}

export default function HomeClient() {
  const router = useRouter();
  const [frase, setFrase] = useState("");
  const [hoy, setHoy] = useState(DIAS[0]);
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState<null | "citas" | "dietas" | "progreso">(null);
  const [dietaSel, setDietaSel] = useState<Dieta | null>(null);
  const [datos, setDatos] = useState(false);

  useEffect(() => {
    setFrase(FRASES[Math.floor(Math.random() * FRASES.length)]);
    setHoy(DIAS[(new Date().getDay() + 6) % 7]);
  }, []);

  const cerrar = () => {
    setModal(null);
    setDietaSel(null);
    setDatos(false);
  };
  const activa = DIETAS.find((d) => d.activa);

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
                <Link href="/ProfileClient" role="menuitem" className="block rounded-lg px-3 py-2 text-sm hover:bg-emerald-50">
                  Perfil
                </Link>
                {/* TODO: supabase.auth.signOut() antes de redirigir */}
                <button role="menuitem" onClick={() => router.push("/start")} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50">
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
          <h1 className="text-3xl font-semibold md:text-4xl">Hola, {cliente.nombre}</h1>
          <p className="mt-3 min-h-[3rem] max-w-xl text-lg text-emerald-50">{frase}</p>
        </section>

        <div className="grid gap-6 md:grid-cols-3">
          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm md:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Mi dieta de la semana</h2>
              <button onClick={() => setModal("dietas")} className={botonSec}>
                Ver mis dietas
              </button>
            </div>
            {activa ? (
              <VistaDieta dieta={activa} diaInicial={hoy} key={hoy} />
            ) : (
              <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-stone-500">Tu nutriólogo aún no te asigna una dieta. Aparecerá aquí cuando esté lista.</p>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold">Mi próxima cita</h2>
            {proximaCita ? (
              <dl className="mt-4 space-y-3">
                {[["Fecha", proximaCita.fecha], ["Hora", proximaCita.hora], ["Nutriólogo", proximaCita.nutriologo]].map(([t, v]) => (
                  <div key={t}>
                    <dt className="text-sm text-stone-500">{t}</dt>
                    <dd className="font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-stone-500">No tienes una cita programada. Tu nutriólogo la agendará en tu próxima consulta.</p>
            )}
            <button onClick={() => setModal("citas")} className="mt-4 text-sm font-medium text-stone-500 underline-offset-4 hover:text-stone-900 hover:underline">
              Ver citas anteriores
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
        <Modal titulo="Citas anteriores" onClose={cerrar}>
          {CITAS_ANTERIORES.length ? (
            <ul className="divide-y divide-stone-200">
              {CITAS_ANTERIORES.map((c) => (
                <li key={c.fecha} className="py-3">
                  <p className="font-semibold">{c.fecha}</p>
                  <p className="text-sm text-stone-500">{c.nutriologo}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl bg-emerald-50 p-4 text-stone-500">Todavía no tienes citas anteriores.</p>
          )}
        </Modal>
      )}

      {modal === "dietas" && (
        <Modal titulo={dietaSel ? dietaSel.nombre : "Mis dietas"} onClose={cerrar}>
          {dietaSel ? (
            <>
              <button onClick={() => setDietaSel(null)} className="text-sm font-medium text-emerald-700 hover:underline">
                Volver a mis dietas
              </button>
              <p className="mt-2 text-sm text-stone-500">{dietaSel.periodo}</p>
              <VistaDieta dieta={dietaSel} diaInicial={DIAS[0]} />
            </>
          ) : (
            <ul className="space-y-2">
              {DIETAS.map((d) => (
                <li key={d.id}>
                  <button onClick={() => setDietaSel(d)} className="flex w-full items-center justify-between rounded-xl border border-stone-200 p-4 text-left hover:border-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                    <span>
                      <span className="block font-semibold">{d.nombre}</span>
                      <span className="text-sm text-stone-500">{d.periodo}</span>
                    </span>
                    {d.activa && <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Activa</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {modal === "progreso" && (
        <>
          <Modal titulo="Mi progreso" onClose={cerrar}>
            <p className="mb-4 text-sm text-stone-500">Cambio entre tu primera consulta y tus medidas actuales.</p>
            <div className="grid grid-cols-2 gap-3 pb-14">
              {METRICAS.map((m) => (
                <Dona key={m.n} m={m} />
              ))}
            </div>
          </Modal>
          <button
            onClick={() => setDatos((v) => !v)}
            aria-label={datos ? "Ocultar datos" : "Ver datos"}
            className="fixed bottom-6 right-6 z-[70] rounded-full bg-stone-900 p-4 text-white shadow-lg hover:bg-stone-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
          >
            <Icono d={datos ? ICONO_OJO : ICONO_OJO_OCULTO} />
          </button>
          {datos && (
            <Modal titulo="Datos de inicio y actuales" onClose={() => setDatos(false)} z="z-[60]">
              <table className="w-full text-left text-sm">
                <thead className="text-stone-500">
                  <tr>
                    <th className="py-2 font-medium">Medida</th>
                    <th className="py-2 font-medium">Inicio</th>
                    <th className="py-2 font-medium">Actual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {METRICAS.map((m) => (
                    <tr key={m.n}>
                      <td className="py-2 font-semibold">{m.n}</td>
                      <td className="py-2">{m.ini} {m.u}</td>
                      <td className="py-2">{m.act} {m.u}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
