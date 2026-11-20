"use client";

import { useId, useState } from "react";

// Muestra una calificación de 1 a 5 (solo lectura).
export function EstrellasLectura({ valor, className = "" }: { valor: number; className?: string }) {
  return (
    <span role="img" aria-label={`${valor} de 5 estrellas`} className={`inline-flex gap-0.5 text-lg leading-none ${className}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} aria-hidden className={n <= valor ? "text-orange-500" : "text-stone-200"}>★</span>
      ))}
    </span>
  );
}

const TEXTOS = ["", "Muy mala", "Mala", "Regular", "Buena", "Excelente"];

// Formulario para calificar: estrellas + comentario opcional. onEnviar devuelve el mensaje de error, o null si salió bien.
export function CalificarCita({ onEnviar }: { onEnviar: (estrellas: number, comentario: string) => Promise<string | null> }) {
  const [valor, setValor] = useState(0);
  const [comentario, setComentario] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const idComentario = useId();

  async function enviar() {
    if (!valor) return setError("Elige de 1 a 5 estrellas.");
    setEnviando(true);
    setError("");
    const e = await onEnviar(valor, comentario.trim());
    setEnviando(false);
    if (e) setError(e);
  }

  return (
    <div className="mt-2 rounded-xl bg-emerald-50 p-3">
      <p className="text-sm font-medium">¿Qué tan satisfecho quedaste con esta cita?</p>
      <div role="radiogroup" aria-label="Calificación de la cita" className="mt-1 flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={valor === n}
            aria-label={`${n} ${n === 1 ? "estrella" : "estrellas"}: ${TEXTOS[n]}`}
            onClick={() => setValor(n)}
            className={`rounded-lg px-1 text-3xl leading-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${n <= valor ? "text-orange-500" : "text-stone-300 hover:text-orange-500"}`}
          >
            ★
          </button>
        ))}
        {valor > 0 && <span className="ml-2 text-sm text-stone-500">{TEXTOS[valor]}</span>}
      </div>
      <label htmlFor={idComentario} className="sr-only">Comentario (opcional)</label>
      <textarea
        id={idComentario}
        value={comentario}
        onChange={(e) => setComentario(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder="Comentario (opcional)"
        className="mt-2 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
      />
      {error && <p role="alert" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-500">{error}</p>}
      <button type="button" onClick={enviar} disabled={enviando} className="mt-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 disabled:opacity-60">
        {enviando ? "Enviando..." : "Enviar calificación"}
      </button>
      <p className="mt-1 text-xs text-stone-500">Solo puedes calificar una vez.</p>
    </div>
  );
}
