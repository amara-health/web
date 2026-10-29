"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const REGLAS: [string, (p: string) => boolean][] = [
  ["Al menos 10 caracteres", (p) => p.length >= 10],
  ["Una letra mayúscula", (p) => /[A-Z]/.test(p)],
  ["Una letra minúscula", (p) => /[a-z]/.test(p)],
  ["Un número", (p) => /[0-9]/.test(p)],
];

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";

export default function CambiarContrasena() {
  const router = useRouter();
  const [nueva, setNueva] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [ver, setVer] = useState(false);
  const [verConfirmar, setVerConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  const cumple = REGLAS.every(([, ok]) => ok(nueva));
  const coincide = nueva.length > 0 && nueva === confirmar;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!cumple || !coincide) return;
    setEnviando(true);
    setError("");
    try {
      // El correo se lee antes del cambio, por si la sesión se cierra después.
      const { data: usuario } = await createClient().auth.getUser();
      const correo = usuario.user?.email ?? "";
      const res = await fetch("/api/auth/cambiar-contrasena", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contrasena: nueva }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "No pudimos cambiar la contraseña. Inténtalo de nuevo.");
      // Al cambiar la contraseña desde el servidor, Supabase puede cerrar la sesión. Se vuelve a iniciar con la contraseña nueva.
      const supabase = createClient();
      const { data: sesion } = await supabase.auth.getSession();
      if (!sesion.session && correo) {
        const { error: errIn } = await supabase.auth.signInWithPassword({ email: correo, password: nueva });
        if (errIn) {
          router.replace("/start");
          return;
        }
      }
      router.replace("/HomeClient");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos cambiar la contraseña. Inténtalo de nuevo.");
      setEnviando(false);
    }
  }

  return (
    <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-stone-50 px-5 py-10 font-sans text-base text-stone-900">
      <div aria-hidden className="absolute -left-16 top-10 -z-10 h-56 w-56 rounded-full bg-emerald-50" />
      <div aria-hidden className="absolute bottom-10 right-10 -z-10 h-24 w-24 rotate-12 rounded-3xl bg-orange-500/10" />

      <main className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm md:p-8">
        <span className="text-xl font-semibold text-emerald-700">Amara</span>
        <h1 className="mt-4 text-2xl font-semibold">Crea tu contraseña</h1>
        <p className="mt-1 text-stone-500">La contraseña que te dio tu nutriólogo es temporal. Elige una propia para continuar.</p>

        <form onSubmit={enviar} className="mt-6 space-y-4">
          <div>
            <label htmlFor="nueva" className="mb-1 block text-sm font-medium">Nueva contraseña</label>
            <div className="relative">
              <input id="nueva" type={ver ? "text" : "password"} value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" required className={`${inputClase} pr-24`} />
              <button type="button" onClick={() => setVer((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-emerald-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                {ver ? "Ocultar" : "Mostrar"}
              </button>
            </div>
          </div>

          <ul className="space-y-1 text-sm" aria-label="Requisitos de la contraseña">
            {REGLAS.map(([texto, ok]) => (
              <li key={texto} className={ok(nueva) ? "text-emerald-700" : "text-stone-500"}>
                <span aria-hidden>{ok(nueva) ? "✓ " : "○ "}</span>
                {texto}
              </li>
            ))}
          </ul>

          <div>
            <label htmlFor="confirmar" className="mb-1 block text-sm font-medium">Confirmar contraseña</label>
            <div className="relative">
              <input id="confirmar" type={verConfirmar ? "text" : "password"} value={confirmar} onChange={(e) => setConfirmar(e.target.value)} autoComplete="new-password" required className={`${inputClase} pr-24`} />
              <button type="button" onClick={() => setVerConfirmar((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-emerald-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                {verConfirmar ? "Ocultar" : "Mostrar"}
              </button>
            </div>
            {confirmar && !coincide && <p role="alert" className="mt-1 text-sm text-red-500">Las contraseñas no coinciden todavía.</p>}
          </div>

          {error && <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">{error}</p>}

          <button type="submit" disabled={!cumple || !coincide || enviando} className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-50">
            {enviando ? "Guardando..." : "Guardar contraseña"}
          </button>
        </form>
      </main>
    </div>
  );
}