"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const REGLAS: [string, (p: string) => boolean][] = [
  ["Al menos 10 caracteres", (p) => p.length >= 10],
  ["Una letra mayúscula", (p) => /[A-Z]/.test(p)],
  ["Una letra minúscula", (p) => /[a-z]/.test(p)],
  ["Un número", (p) => /[0-9]/.test(p)],
];
const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";

// Aquí llega el enlace del correo. El cliente de Supabase canjea el código de la dirección y abre una sesión temporal de recuperación.
export default function RestablecerContrasena() {
  const [supabase] = useState(() => createClient());
  const [estado, setEstado] = useState<"verificando" | "listo" | "invalido">("verificando");
  const [nueva, setNueva] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [ver, setVer] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const url = new URL(window.location.href);
    const fallo = url.searchParams.get("error") || new URLSearchParams(url.hash.replace(/^#/, "")).get("error");
    if (fallo) return setEstado("invalido");
    // Enlaces de correo pedidos desde el servidor (alta de paciente o reenvío): traen la sesión en el hash de la dirección.
    const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    if (accessToken && refreshToken) {
      window.history.replaceState(null, "", url.pathname); // no deja los tokens en la barra de direcciones
      void supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken }).then(({ error }) => setEstado(error ? "invalido" : "listo"));
    }
    const { data } = supabase.auth.onAuthStateChange((evento, sesion) => {
      if (evento === "PASSWORD_RECOVERY" || (sesion && (evento === "SIGNED_IN" || evento === "INITIAL_SESSION"))) setEstado("listo");
    });
    // Si en unos segundos no hubo sesión, el enlace venció, ya se usó o se abrió en otro navegador.
    const t = setTimeout(async () => {
      const { data: s } = await supabase.auth.getSession();
      setEstado((e) => (e === "verificando" ? (s.session ? "listo" : "invalido") : e));
    }, 4000);
    return () => { data.subscription.unsubscribe(); clearTimeout(t); };
  }, [supabase]);

  const cumple = REGLAS.every(([, ok]) => ok(nueva));
  const coincide = nueva.length > 0 && nueva === confirmar;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!cumple) return setError("La contraseña no cumple con todos los requisitos.");
    if (!coincide) return setError("Las contraseñas no coinciden.");
    setEnviando(true);
    setError("");
    const { error: err } = await supabase.auth.updateUser({ password: nueva });
    if (err) {
      setEnviando(false);
      return setError(/same|different|igual/i.test(err.message) ? "La contraseña nueva debe ser diferente a la anterior." : "No se pudo cambiar la contraseña. Pide un enlace nuevo e inténtalo otra vez.");
    }
    // Si era un paciente con contraseña temporal, ya no la necesita.
    await fetch("/api/auth/restablecer", { method: "POST" }).catch(() => {});
    await supabase.auth.signOut();
    window.location.assign("/start?motivo=restablecida");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 p-4 font-sans text-base text-stone-900">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <p className="text-xl font-semibold text-emerald-700">Amara</p>
        <h1 className="mt-4 text-2xl font-semibold">Crea tu contraseña nueva</h1>

        {estado === "verificando" && <div role="status" aria-label="Verificando enlace" className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" /></div>}

        {estado === "invalido" && (
          <div className="mt-4 space-y-4">
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">El enlace venció, ya se usó o se abrió en otro navegador. Pide uno nuevo.</p>
            <Link href="/olvide-contrasena" className="block w-full rounded-xl bg-emerald-700 px-4 py-3 text-center text-base font-semibold text-white hover:bg-emerald-800">Pedir un enlace nuevo</Link>
          </div>
        )}

        {estado === "listo" && (
          <form onSubmit={enviar} className="mt-4 space-y-4">
            <div>
              <label htmlFor="nueva" className="mb-1 block text-sm font-medium">Contraseña nueva</label>
              <div className="flex gap-2">
                <input id="nueva" type={ver ? "text" : "password"} required autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} className={inputClase} />
                <button type="button" onClick={() => setVer((v) => !v)} className="shrink-0 rounded-xl border border-stone-200 px-3 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">{ver ? "Ocultar" : "Ver"}</button>
              </div>
              <ul className="mt-2 space-y-0.5 text-sm" aria-label="Requisitos de la contraseña">
                {REGLAS.map(([t, ok]) => (
                  <li key={t} className={ok(nueva) ? "text-emerald-700" : "text-stone-500"}>{ok(nueva) ? "✓" : "○"} {t}</li>
                ))}
              </ul>
            </div>
            <div>
              <label htmlFor="confirmar" className="mb-1 block text-sm font-medium">Confirmar contraseña</label>
              <input id="confirmar" type={ver ? "text" : "password"} required autoComplete="new-password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} className={inputClase} />
            </div>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
            <button type="submit" disabled={enviando} className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-60">
              {enviando ? "Guardando..." : "Guardar contraseña"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
