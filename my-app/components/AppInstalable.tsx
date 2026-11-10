"use client";

import { useEffect, useState } from "react";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// Registra el service worker y ofrece instalar la app: botón en Android/Chrome e instrucciones en iPhone (Safari no tiene botón de instalar).
export default function AppInstalable() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [ios, setIos] = useState(false);
  const [oculto, setOculto] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const instalada = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    let descartado = false;
    try { descartado = localStorage.getItem("amara-instalar-oculto") === "1"; } catch {}
    if (instalada || descartado) return;
    const esIos = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
    setIos(esIos);
    if (esIos) setOculto(false);
    // Se guarda también en window para que el botón "Descargar app" de la página de inicio pueda usar el mismo evento.
    const alt = (e: Event) => { e.preventDefault(); (window as unknown as { __amaraInstalar?: Event }).__amaraInstalar = e; window.dispatchEvent(new Event("amara-instalar-listo")); setEvento(e as EventoInstalar); setOculto(false); };
    window.addEventListener("beforeinstallprompt", alt);
    return () => window.removeEventListener("beforeinstallprompt", alt);
  }, []);

  function cerrar() {
    setOculto(true);
    try { localStorage.setItem("amara-instalar-oculto", "1"); } catch {}
  }

  if (oculto || (!evento && !ios)) return null;
  return (
    <div role="region" aria-label="Instalar la app" className="fixed inset-x-0 bottom-0 z-50 border-t border-stone-200 bg-white p-4 shadow-lg" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
      <div className="mx-auto flex max-w-3xl items-start justify-between gap-3">
        <div className="text-sm text-stone-900">
          <p className="font-semibold">Instala Amara en tu celular</p>
          {ios ? (
            <p className="mt-0.5 text-stone-500">Abre esta página en Safari, toca el botón Compartir y elige “Agregar a pantalla de inicio”.</p>
          ) : (
            <p className="mt-0.5 text-stone-500">Úsala como app, sin abrir el navegador.</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {evento && (
            <button type="button" onClick={async () => { await evento.prompt(); await evento.userChoice.catch(() => null); setEvento(null); cerrar(); }} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
              Instalar
            </button>
          )}
          <button type="button" onClick={cerrar} aria-label="Cerrar" className="rounded-xl border border-stone-200 px-3 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">✕</button>
        </div>
      </div>
    </div>
  );
}
