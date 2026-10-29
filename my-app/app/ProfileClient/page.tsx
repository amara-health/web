"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { SECCIONES, analisisDe, estructuradosDe, slug, type Analisis } from "@/lib/historia";

type Ficha = {
  nombre: string; apellido: string; fecha_nacimiento: string; edad: number; genero: string; estado_civil: string; telefono: string; correo: string;
  colonia: string; municipio: string; codigo_postal: string; motivo_consulta: string; historia: Record<string, unknown> | null;
};
type Seccion = { titulo: string; campos: [string, string][]; analisis?: Analisis[]; etiquetas?: { titulo: string; valores: string[] }[] };

// Condiciones, alergias e intolerancias que sí tienen datos.
function etiquetasDe(historia: Record<string, unknown>) {
  const e = estructuradosDe(historia);
  return [
    { titulo: "Condiciones de salud", valores: e.condiciones },
    { titulo: "Alergias alimentarias", valores: e.alergias },
    { titulo: "Intolerancias", valores: e.intolerancias },
  ].filter((x) => x.valores.length);
}

// Del formulario de alta se muestran solo los datos que sí se llenaron.
function seccionesDe(f: Ficha): Seccion[] {
  const generales: Seccion = {
    titulo: "Datos generales",
    campos: [
      ["Nombre", `${f.nombre} ${f.apellido ?? ""}`.trim()],
      ["Fecha de nacimiento", new Date(`${f.fecha_nacimiento}T00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })],
      ["Edad", `${f.edad} años`],
      ["Género", f.genero],
      ["Estado civil", f.estado_civil],
      ["Teléfono", f.telefono],
      ["Correo electrónico", f.correo],
      ["Dirección", `${f.colonia}, ${f.municipio}, C.P. ${f.codigo_postal}`],
      ["Motivo de consulta", f.motivo_consulta],
    ],
  };
  const historia = f.historia ?? {};
  const resto = SECCIONES.slice(1)
    .map((s): Seccion => ({
      titulo: s.titulo,
      campos: s.campos.flatMap(([etiqueta]) => {
        const v = historia[slug(etiqueta)];
        return typeof v === "string" && v ? [[etiqueta, v] as [string, string]] : [];
      }),
      analisis: s.analisis ? analisisDe(historia) : undefined,
      etiquetas: s.estructurado ? etiquetasDe(historia) : undefined,
    }))
    .filter((s) => s.campos.length || s.analisis?.length || s.etiquetas?.length);
  return [generales, ...resto];
}

export default function ProfileClient() {
  const [supabase] = useState(() => createClient());
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [secciones, setSecciones] = useState<Seccion[]>([]);

  useEffect(() => {
    let activo = true;
    (async () => {
      const { data, error } = await supabase
        .from("clientes_v")
        .select("nombre, apellido, fecha_nacimiento, edad, genero, estado_civil, telefono, correo, colonia, municipio, codigo_postal, motivo_consulta, historia")
        .maybeSingle();
      if (!activo) return;
      if (error || !data) setError("No pudimos cargar tu información. Recarga la página para intentarlo de nuevo.");
      else setSecciones(seccionesDe(data as Ficha));
      setCargando(false);
    })();
    return () => {
      activo = false;
    };
  }, [supabase]);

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
        ) : error ? (
          <p role="alert" className="mt-8 rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{error}</p>
        ) : (
          <div className="mt-8 space-y-6">
            {secciones.map((s) => (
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
                {s.etiquetas?.map((e) => (
                  <div key={e.titulo} className="relative mt-4">
                    <p className="text-sm text-stone-500">{e.titulo}</p>
                    <ul className="mt-1 flex flex-wrap gap-2">
                      {e.valores.map((v) => (
                        <li key={v} className="rounded-full bg-emerald-50 px-3 py-1 text-sm">{v}</li>
                      ))}
                    </ul>
                  </div>
                ))}
                {s.analisis && (
                  <ul className="relative mt-4 space-y-3">
                    {s.analisis.map((a, i) => (
                      <li key={i} className="rounded-xl bg-emerald-50 p-4">
                        <p className="font-semibold">{a.parametro}</p>
                        <p className="mt-0.5">
                          {a.resultado}
                          {a.referencia && <span className="text-stone-500"> · referencia: {a.referencia}</span>}
                        </p>
                        {a.fecha && <p className="text-sm text-stone-500">{new Date(`${a.fecha}T00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}</p>}
                        {a.interpretacion && <p className="mt-1 text-sm text-stone-500">{a.interpretacion}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
