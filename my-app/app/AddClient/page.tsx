"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Tipo = "text" | "date" | "number" | "area" | "email" | "tel";
type Campo = [string, Tipo?];
type Seccion = { titulo: string; obligatoria?: boolean; campos: Campo[] };

const SECCIONES: Seccion[] = [
  {
    titulo: "Datos generales e historia personal",
    obligatoria: true,
    campos: [["Nombre del paciente"], ["Fecha de nacimiento", "date"], ["Género"], ["Edad", "number"], ["Colonia"], ["Municipio"], ["Código postal"], ["Teléfono", "tel"], ["Correo electrónico", "email"], ["Estado civil"], ["Motivo de consulta", "area"]],
  },
  {
    titulo: "Salud personal y familiar",
    campos: [["Antecedentes personales", "area"], ["Antecedentes familiares (padres, hermanos, abuelos)", "area"], ["Cáncer (tipo)"], ["Otras enfermedades", "area"], ["Embarazos", "number"], ["Hijos", "number"], ["Cesáreas", "number"], ["Abortos", "number"], ["Alergias alimentarias", "area"]],
  },
  {
    titulo: "Historia social",
    campos: [["Dinero para alimentos en casa por día", "number"], ["Personas que viven en el hogar", "number"], ["Ocupación"], ["Cuenta con apoyo médico social"]],
  },
  {
    titulo: "Experiencia dietética",
    campos: [["Tratamientos nutricionales previos", "area"], ["Número de veces", "number"], ["Acudió con nutriólogo"], ["Tipo de tratamiento"], ["Edad de inicio", "number"], ["Resultados obtenidos", "area"]],
  },
  {
    titulo: "Conocimientos, creencias y actitudes",
    campos: [["Motivaciones para el tratamiento", "area"], ["Barreras o complicaciones esperadas", "area"], ["Alternativas", "area"], ["Importancia del cambio (1-10)", "number"], ["Disposición al cambio (1-10)", "number"], ["Expectativas de avance", "area"], ["Percepción de su estado de salud"], ["Hábitos alimenticios", "area"], ["Peso ideal", "number"], ["Conformidad con su apariencia"], ["Culpa relacionada con la comida"]],
  },
  {
    titulo: "Comportamiento alimentario",
    campos: [["Comidas al día", "number"], ["Hora de mayor apetito"], ["Comidas fuera de casa", "area"], ["Tiempo promedio de comida"], ["Percepción del apetito"], ["Saciedad"], ["Se acuesta después de comer"], ["Preferencias alimentarias", "area"], ["Aversiones alimentarias", "area"], ["Alimentos eliminados", "area"], ["Influencia del estado de ánimo"], ["Antojos menstruales"], ["Quién prepara los alimentos"], ["Sal extra"], ["Aceites y cocciones más usados", "area"]],
  },
  {
    titulo: "Ingestión de alimentos y bebidas",
    campos: [["Recordatorio 24 h: desayuno", "area"], ["Recordatorio 24 h: comida", "area"], ["Recordatorio 24 h: cena", "area"], ["Recordatorio 24 h: colaciones", "area"], ["Consumo de agua natural"], ["Frecuencia de consumo por grupos de alimentos", "area"], ["Alcohol"], ["Cafeína"], ["Tabaco"], ["Drogas"], ["Macronutrimentos y porcentaje de adecuación", "area"]],
  },
  {
    titulo: "Medicamentos y suplementos",
    campos: [["Fármacos", "area"], ["Suplementos, complementos y vitaminas", "area"], ["Anticonceptivos"], ["Lactancia"], ["Embarazo actual"], ["Climaterio o menopausia"]],
  },
  {
    titulo: "Actividad física y descanso",
    campos: [["Actividad física (tipo, frecuencia, duración)", "area"], ["Horas de sueño", "number"], ["Uso de televisión o computadora"], ["Ocupaciones en día habitual y fin de semana", "area"]],
  },
  {
    titulo: "Datos bioquímicos y pruebas médicas",
    campos: [["Parámetro"], ["Fecha de la prueba", "date"], ["Resultado"], ["Valor de referencia"], ["Interpretación", "area"]],
  },
  {
    titulo: "Historial de peso y hallazgos físicos",
    campos: [["Peso máximo (kg)", "number"], ["Peso mínimo (kg)", "number"], ["Peso habitual (kg)", "number"], ["Peso deseado (kg)", "number"], ["Cambios recientes de peso", "area"], ["Indicadores físicos (ojos, boca, uñas, piel, cabello)", "area"], ["Presión arterial"], ["Glucosa capilar"], ["Problemas gastrointestinales", "area"]],
  },
  {
    titulo: "Diagnóstico e intervención nutricia",
    campos: [["Diagnóstico nutricio / lista de problemas", "area"], ["Indicación", "area"], ["Metas establecidas", "area"], ["Temas de educación", "area"], ["Otras estrategias", "area"]],
  },
];

const slug = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

// TODO: reemplazar por la inserción en Supabase (el servidor también genera la contraseña inicial del cliente).
async function guardarCliente(datos: Record<string, string>): Promise<boolean> {
  console.log("nuevo cliente", datos);
  return true;
}

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";

export default function AddClient() {
  const router = useRouter();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    setGuardando(true);
    setError("");
    const ok = await guardarCliente(datos);
    setGuardando(false);
    if (!ok) return setError("No pudimos guardar al cliente. Inténtalo de nuevo.");
    setAviso("Cliente agregado");
    setTimeout(() => router.push("/HomeNutri"), 1200);
  }

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link href="/HomeNutri" className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
            ← Volver
          </Link>
          <span className="text-xl font-semibold text-emerald-700">Amara</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-8">
        <h1 className="text-3xl font-semibold">Nuevo cliente</h1>
        <p className="mt-1 text-stone-500">Solo los datos generales son obligatorios. El resto puedes completarlo ahora o en una cita posterior.</p>

        <form onSubmit={enviar} className="mt-8 space-y-4">
          {SECCIONES.map((s, i) => (
            <details key={s.titulo} open={i === 0} className="group rounded-2xl border border-stone-200 bg-white shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-6 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                <span className="text-lg font-semibold">
                  {s.titulo}
                  {s.obligatoria && <span className="ml-2 rounded-full bg-orange-500/15 px-2 py-0.5 text-xs font-semibold">Obligatorio</span>}
                </span>
                <span aria-hidden className="text-stone-500 transition group-open:rotate-180">⌄</span>
              </summary>
              <div className="grid gap-4 border-t border-stone-200 p-6 sm:grid-cols-2">
                {s.campos.map(([etiqueta, tipo = "text"]) => {
                  const id = slug(etiqueta);
                  return (
                    <div key={id} className={tipo === "area" ? "sm:col-span-2" : ""}>
                      <label htmlFor={id} className="mb-1 block text-sm font-medium">
                        {etiqueta}
                      </label>
                      {tipo === "area" ? (
                        <textarea id={id} name={id} rows={3} required={s.obligatoria} className={inputClase} />
                      ) : (
                        <input id={id} name={id} type={tipo} required={s.obligatoria} min={tipo === "number" ? 0 : undefined} step={tipo === "number" ? "any" : undefined} className={inputClase} />
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          ))}

          {error && (
            <p role="alert" className="rounded-xl bg-orange-50 px-4 py-3 text-sm">
              {error}
            </p>
          )}
          <button type="submit" disabled={guardando} className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white shadow-sm hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-60">
            {guardando ? "Guardando..." : "Agregar cliente"}
          </button>
        </form>
      </main>

      {aviso && (
        <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-xl bg-stone-900 px-5 py-3 text-sm font-medium text-white shadow-lg">
          {aviso}
        </div>
      )}
    </div>
  );
}
