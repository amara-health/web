"use client";

import { KeyboardEvent, useState } from "react";
import { CONDICIONES, MAX_LISTA } from "@/lib/historia";

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";

// Lista de etiquetas: se escribe un elemento y se agrega con Enter o coma. Se usa para alergias e intolerancias.
export function EtiquetasInput({ id, etiqueta, ayuda, valores, onChange, placeholder }: { id: string; etiqueta: string; ayuda?: string; valores: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [texto, setTexto] = useState("");

  function agregar(crudo: string) {
    const t = crudo.trim().slice(0, 60);
    if (!t || valores.length >= MAX_LISTA || valores.some((v) => v.toLowerCase() === t.toLowerCase())) return setTexto("");
    onChange([...valores, t]);
    setTexto("");
  }

  function alTeclear(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault(); // Enter no debe enviar el formulario
      agregar(texto);
    } else if (e.key === "Backspace" && !texto && valores.length) {
      onChange(valores.slice(0, -1));
    }
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{etiqueta}</label>
      <input id={id} value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={alTeclear} onBlur={() => agregar(texto)} placeholder={placeholder} className={inputClase} />
      {ayuda && <p className="mt-1 text-sm text-stone-500">{ayuda}</p>}
      {valores.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {valores.map((v) => (
            <li key={v} className="flex items-center gap-1 rounded-full bg-emerald-50 py-1 pl-3 pr-2 text-sm">
              {v}
              <button type="button" onClick={() => onChange(valores.filter((x) => x !== v))} aria-label={`Quitar ${v}`} className="rounded-full px-1 text-stone-500 hover:text-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Casillas de condiciones de salud.
export function CondicionesChecks({ valores, onChange }: { valores: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">Condiciones de salud</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {CONDICIONES.map((c) => (
          <label key={c} className="flex cursor-pointer items-center gap-2 text-base">
            <input
              type="checkbox"
              checked={valores.includes(c)}
              onChange={(e) => onChange(e.target.checked ? [...valores, c] : valores.filter((x) => x !== c))}
              className="h-4 w-4 accent-emerald-700"
            />
            {c}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// Bloque completo: condiciones, alergias e intolerancias.
export function BloqueSalud({ condiciones, alergias, intolerancias, onCondiciones, onAlergias, onIntolerancias, prefijo = "salud" }: {
  condiciones: string[]; alergias: string[]; intolerancias: string[];
  onCondiciones: (v: string[]) => void; onAlergias: (v: string[]) => void; onIntolerancias: (v: string[]) => void; prefijo?: string;
}) {
  return (
    <div className="space-y-5">
      <CondicionesChecks valores={condiciones} onChange={onCondiciones} />
      <EtiquetasInput id={`${prefijo}-alergias`} etiqueta="Alergias alimentarias" ayuda="Escribe cada alimento y pulsa Enter (por ejemplo: cacahuate, mariscos, huevo)." valores={alergias} onChange={onAlergias} placeholder="Cacahuate" />
      <EtiquetasInput id={`${prefijo}-intolerancias`} etiqueta="Intolerancias" ayuda="Por ejemplo: lactosa, gluten." valores={intolerancias} onChange={onIntolerancias} placeholder="Lactosa" />
    </div>
  );
}
