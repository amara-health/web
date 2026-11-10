"use client";

import { useEffect, useState } from "react";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// Botón fijo "Descargar app". En Android/Chrome abre el instalador del sistema; en iPhone (y si el navegador no lo permite) muestra los pasos.
export default function BotonDescargarApp({ className = "" }: { className?: string }) {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [instalada, setInstalada] = useState(false);
  const [ios, setIos] = useState(false);
  const [pasos, setPasos] = useState(false);

  useEffect(() => {
    setInstalada(window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const tomar = () => { const e = (window as unknown as { __amaraInstalar?: Event }).__amaraInstalar; if (e) setEvento(e as EventoInstalar); };
    tomar();
    window.addEventListener("amara-instalar-listo", tomar);
    window.addEventListener("appinstalled", () => setInstalada(true));
    return () => window.removeEventListener("amara-instalar-listo", tomar);
  }, []);

  if (instalada) return null;

  async function pulsar() {
    if (evento) {
      await evento.prompt();
      await evento.userChoice.catch(() => null);
      setEvento(null);
      (window as unknown as { __amaraInstalar?: Event }).__amaraInstalar = undefined;
    } else setPasos(true);
  }

  return (
    <>
      <button type="button" onClick={pulsar} className={`rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 ${className}`}>
        Descargar app
      </button>
      {pasos && (
        <div role="dialog" aria-modal="true" aria-label="Cómo instalar la app" className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 p-4 sm:items-center" onClick={() => setPasos(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-stone-900 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold">Instala Amara en tu celular</h2>
            {ios ? (
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
                <li>Abre esta página en <strong>Safari</strong> (en otros navegadores del iPhone no aparece la opción).</li>
                <li>Toca el botón <strong>Compartir</strong> (el cuadro con una flecha hacia arriba).</li>
                <li>Elige <strong>“Agregar a pantalla de inicio”</strong> y confirma con <strong>Agregar</strong>.</li>
              </ol>
            ) : (
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
                <li>Abre esta página en <strong>Chrome</strong>.</li>
                <li>Toca el menú <strong>⋮</strong> (arriba a la derecha).</li>
                <li>Elige <strong>“Instalar app”</strong> o <strong>“Agregar a la pantalla principal”</strong>.</li>
              </ol>
            )}
            <button type="button" onClick={() => setPasos(false)} className="mt-4 w-full rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">Entendido</button>
          </div>
        </div>
      )}
    </>
  );
}
