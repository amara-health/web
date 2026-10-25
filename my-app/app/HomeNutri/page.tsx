"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const FRASES = [
  "Bienvenido de nuevo. Tus clientes cuentan contigo hoy.",
  "Cada consulta es una oportunidad de cambiar un hábito.",
  "Un buen plan empieza con escuchar bien. Buen día.",
  "El progreso de tus clientes también es tu trabajo bien hecho.",
  "Qué gusto verte. Revisemos cómo viene la agenda.",
];
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const SEMANA = ["L", "M", "X", "J", "V", "S", "D"];

type Cliente = { id: string; nombre: string; correo: string; nuevo: boolean };
type Cita = { id: string; fecha: string; hora: string; cliente: string }; // fecha: AAAA-MM-DD

const clave = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// TODO: reemplazar por datos de Supabase (solo los clientes y citas de este nutriólogo).
const NUTRI = { nombre: "—", celular: "—", correo: "—" };
const CLIENTES: Cliente[] = [{ id: "1", nombre: "Cliente de ejemplo", correo: "cliente@ejemplo.com", nuevo: true }];
const hoyBase = new Date();
const CITAS: Cita[] = [
  { id: "1", fecha: clave(hoyBase), hora: "10:00", cliente: "Cita de ejemplo" },
  { id: "2", fecha: clave(new Date(hoyBase.getFullYear(), hoyBase.getMonth(), hoyBase.getDate() + 3)), hora: "16:30", cliente: "Cita de ejemplo" },
];

export default function HomeNutri() {
  const router = useRouter();
  const [frase, setFrase] = useState("");
  const [menu, setMenu] = useState(false);
  const [mes, setMes] = useState(() => new Date(hoyBase.getFullYear(), hoyBase.getMonth(), 1));
  const [dia, setDia] = useState(clave(hoyBase));

  const [perfil, setPerfil] = useState(false);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    setFrase(FRASES[Math.floor(Math.random() * FRASES.length)]);
    // TODO: sustituir por la carga real de clientes y citas; aquí solo simula la espera.
    const t = setTimeout(() => setCargando(false), 700);
    return () => clearTimeout(t);
  }, []);

  const celdas = useMemo(() => {
    const inicio = (mes.getDay() + 6) % 7;
    const total = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    return [...Array(inicio).fill(null), ...Array.from({ length: total }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), i + 1))];
  }, [mes]);
  const citasDelDia = CITAS.filter((c) => c.fecha === dia);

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
                <button role="menuitem" onClick={() => { setMenu(false); setPerfil(true); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50">
                  Perfil
                </button>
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
          <h1 className="text-3xl font-semibold md:text-4xl">Hola de nuevo</h1>
          <p className="mt-3 min-h-[3rem] max-w-xl text-lg text-emerald-50">{frase}</p>
        </section>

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
            ) : CLIENTES.length ? (
              <ul className="mt-4 divide-y divide-stone-200">
                {CLIENTES.map((c) => (
                  <li key={c.id}>
                    {/* TODO: pasar el id real, por ejemplo /ClientPlan?id=... */}
                    <button onClick={() => router.push("/ClientPlan")} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                      <span>
                        <span className="block font-semibold">{c.nombre}</span>
                        <span className="text-sm text-stone-500">{c.correo}</span>
                      </span>
                      {c.nuevo && <span className="rounded-full bg-orange-500/15 px-3 py-1 text-xs font-semibold text-stone-900">Cliente nuevo</span>}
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
                {MESES[mes.getMonth()]} {mes.getFullYear()}
              </h2>
              <div className="flex gap-1">
                <button aria-label="Mes anterior" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} className="rounded-lg px-3 py-1 text-stone-500 hover:bg-emerald-50 hover:text-stone-900">
                  ‹
                </button>
                <button aria-label="Mes siguiente" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} className="rounded-lg px-3 py-1 text-stone-500 hover:bg-emerald-50 hover:text-stone-900">
                  ›
                </button>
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
                    onClick={() => setDia(clave(d))}
                    aria-pressed={dia === clave(d)}
                    className={`relative rounded-xl py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                      dia === clave(d) ? "bg-emerald-700 font-semibold text-white" : clave(d) === clave(hoyBase) ? "bg-emerald-50 font-semibold" : "hover:bg-stone-100"
                    }`}
                  >
                    {d.getDate()}
                    {CITAS.some((c) => c.fecha === clave(d)) && <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-orange-500" />}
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
                    <li key={c.id} className="flex justify-between rounded-xl bg-emerald-50 px-4 py-3">
                      <span className="font-semibold">{c.hora}</span>
                      <span className="text-stone-500">{c.cliente}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-stone-500">No hay citas este día.</p>
              )}
            </div>
          </section>
        </div>
      </main>

      {perfil && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4" onClick={() => setPerfil(false)}>
          <div role="dialog" aria-modal="true" aria-label="Mi perfil" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl">
            <div className="mb-4 flex items-start justify-between">
              <h2 className="text-xl font-semibold">Mi perfil</h2>
              <button onClick={() => setPerfil(false)} aria-label="Cerrar" className="rounded-lg p-1 text-stone-500 hover:text-stone-900">✕</button>
            </div>
            {/* TODO: datos reales del nutriólogo desde Supabase */}
            <dl className="space-y-4">
              {[["Nombre", NUTRI.nombre], ["Celular", NUTRI.celular], ["Correo electrónico", NUTRI.correo], ["Clientes registrados", String(CLIENTES.length)]].map(([t, v]) => (
                <div key={t}>
                  <dt className="text-sm text-stone-500">{t}</dt>
                  <dd className="text-lg">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
