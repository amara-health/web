"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { urlSitio } from "@/lib/sitio";

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";
const ESPERA = 60; // segundos entre un envío y otro

// Pide el enlace para crear una contraseña nueva. Siempre responde lo mismo, exista o no el correo (no revela qué cuentas hay).
export default function OlvideContrasena() {
  const [supabase] = useState(() => createClient());
  const [correo, setCorreo] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [espera, setEspera] = useState(0);

  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (espera > 0) return;
    setEnviando(true);
    setError("");
    const { error: err } = await supabase.auth.resetPasswordForEmail(correo.trim().toLowerCase(), { redirectTo: `${urlSitio(window.location.origin)}/restablecer-contrasena` });
    setEnviando(false);
    // Solo se avisa de fallas que no dependen de la cuenta (por ejemplo, demasiados intentos o sin conexión).
    if (err && (err.status === 429 || /rate|limit|fetch|network/i.test(err.message))) {
      setError(err.status === 429 || /rate|limit/i.test(err.message) ? "Se enviaron demasiados correos. Espera unos minutos e inténtalo de nuevo." : "No hay conexión. Inténtalo de nuevo.");
      return;
    }
    setEnviado(true);
    setEspera(ESPERA);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 p-4 font-sans text-base text-stone-900">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <p className="text-xl font-semibold text-emerald-700">Amara</p>
        <h1 className="mt-4 text-2xl font-semibold">Recuperar contraseña</h1>
        <p className="mt-1 text-sm text-stone-500">Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva.</p>
        <form onSubmit={enviar} className="mt-5 space-y-4">
          <div>
            <label htmlFor="correo" className="mb-1 block text-sm font-medium">Correo electrónico</label>
            <input id="correo" type="email" required autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="tucorreo@ejemplo.com" className={inputClase} />
          </div>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
          {enviado && (
            <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm">
              Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña. Revisa también la carpeta de spam. El enlace vence en poco tiempo.
            </p>
          )}
          <button type="submit" disabled={enviando || espera > 0} className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-60">
            {enviando ? "Enviando..." : espera > 0 ? `Reenviar en ${espera} s` : enviado ? "Reenviar enlace" : "Enviar enlace"}
          </button>
        </form>
        <Link href="/start" className="mt-4 block text-center text-sm font-medium text-stone-500 hover:text-stone-900">Volver a iniciar sesión</Link>
      </div>
    </div>
  );
}
