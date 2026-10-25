"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Seccion = { titulo: string; campos: [string, string][] };

// TODO: reemplazar por los datos reales del cliente desde Supabase.
const SECCIONES: Seccion[] = [
  {
    titulo: "Datos generales",
    campos: [["Nombre", "—"], ["Fecha de nacimiento", "—"], ["Género", "—"], ["Estado civil", "—"], ["Teléfono", "—"], ["Correo electrónico", "—"], ["Dirección", "—"], ["Motivo de consulta", "—"]],
  },
  {
    titulo: "Salud y antecedentes",
    campos: [["Antecedentes personales", "—"], ["Antecedentes familiares", "—"], ["Alergias alimentarias", "—"], ["Medicamentos y suplementos", "—"]],
  },
  {
    titulo: "Historia social",
    campos: [["Ocupación", "—"], ["Personas en el hogar", "—"], ["Gasto diario en alimentos", "—"], ["Apoyo médico social", "—"]],
  },
  {
    titulo: "Alimentación",
    campos: [["Comidas al día", "—"], ["Preferencias", "—"], ["Aversiones", "—"], ["Consumo de agua", "—"]],
  },
  {
    titulo: "Actividad física y descanso",
    campos: [["Actividad física", "—"], ["Horas de sueño", "—"], ["Tiempo frente a pantallas", "—"]],
  },
];

export default function ProfileClient() {
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    // TODO: sustituir por la consulta real; aquí solo simula la carga.
    const t = setTimeout(() => setCargando(false), 600);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link
            href="/HomeClient"
            className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          >
            ← Volver a mi plan
          </Link>
          <span className="text-xl font-semibold text-emerald-700">Amara</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-8">
        <h1 className="text-3xl font-semibold">Mi perfil</h1>
        <p className="mt-1 text-stone-500">Tu información personal, tal como la registró tu nutriólogo.</p>

        {cargando ? (
          <div role="status" aria-label="Cargando" className="flex justify-center py-24">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" />
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            {SECCIONES.map((s) => (
              <section key={s.titulo} className="relative overflow-hidden rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <div aria-hidden className="absolute -right-6 -top-6 h-20 w-20 rounded-full bg-emerald-50" />
                <h2 className="relative text-xl font-semibold">{s.titulo}</h2>
                <dl className="relative mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                  {s.campos.map(([etiqueta, valor]) => (
                    <div key={etiqueta}>
                      <dt className="text-sm text-stone-500">{etiqueta}</dt>
                      <dd className="mt-0.5 text-lg">{valor}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
