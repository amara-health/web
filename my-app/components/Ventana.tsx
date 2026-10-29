"use client";

import { ReactNode } from "react";

export default function Ventana({
  titulo,
  onClose,
  ancho = "max-w-lg",
  z = "z-50",
  children,
}: {
  titulo: string;
  onClose: () => void;
  ancho?: string;
  z?: string;
  children: ReactNode;
}) {
  return (
    <div className={`fixed inset-0 ${z} flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4`} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
        className={`max-h-[90vh] w-full ${ancho} overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl`}
      >
        <div className="mb-4 flex items-start justify-between">
          <h2 className="text-xl font-semibold">{titulo}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1 text-stone-500 hover:text-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
