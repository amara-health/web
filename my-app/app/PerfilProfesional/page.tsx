"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import DocumentosNutriologo from "@/components/DocumentosNutriologo";

export default function PerfilProfesional() {
  const [supabase] = useState(() => createClient());
  const [datos, setDatos] = useState<{ nombre: string; escuela: string; carrera: string; cedula: string } | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase.from("perfiles").select("nombre, apellido, escuela, carrera, cedula").eq("id", user.id).maybeSingle();
        if (data) setDatos({ nombre: `${data.nombre ?? ""} ${data.apellido ?? ""}`.trim(), escuela: data.escuela ?? "", carrera: data.carrera ?? "", cedula: data.cedula ?? "" });
      }
      setCargando(false);
    })();
  }, [supabase]);

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link href="/HomeNutri" className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">← Volver</Link>
          <span className="text-xl font-semibold text-emerald-700">Amara</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
        <div>
          <h1 className="text-3xl font-semibold">Mi perfil profesional</h1>
          <p className="mt-1 text-stone-500">Tu formación y los documentos que respaldan tu perfil. Los datos y documentos los captura el administrador.</p>
        </div>
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          {cargando ? <p className="text-sm text-stone-500">Cargando...</p> : (
            <dl className="space-y-3 text-sm">
              <div><dt className="text-stone-500">Nombre</dt><dd className="font-semibold">{datos?.nombre || "—"}</dd></div>
              <div><dt className="text-stone-500">Carrera estudiada</dt><dd className="font-semibold">{datos?.carrera || "Aún no registrada (pídele al administrador que la capture)"}</dd></div>
              <div><dt className="text-stone-500">Cédula profesional</dt><dd className="font-semibold">{datos?.cedula || "Aún no registrada (pídele al administrador que la capture)"}</dd></div>
              <div><dt className="text-stone-500">Escuela donde realizó sus estudios</dt><dd className="font-semibold">{datos?.escuela || "Aún no registrada (pídele al administrador que la capture)"}</dd></div>
            </dl>
          )}
        </section>
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <DocumentosNutriologo soloLectura />
        </section>
      </main>
    </div>
  );
}
