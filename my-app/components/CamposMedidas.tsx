"use client";

import type { FormEvent } from "react";
import { COMPLEXIONES, MEDIDAS_OBLIGATORIAS, MEDIDAS_OPCIONALES, calcularImc } from "@/lib/medidas";

// Campos de las medidas: primero los obligatorios (peso, talla e IMC) y después los opcionales.
// Con "valores" + "onCambio" es controlado; con "valoresIniciales" se deja al formulario.
export function CamposMedidas({ prefijo, clase, valores, onCambio, valoresIniciales }: {
  prefijo: string;
  clase: string;
  valores?: Record<string, string>;
  onCambio?: (k: string, v: string) => void;
  valoresIniciales?: Record<string, unknown> | null;
}) {
  // El IMC se calcula solo al cambiar peso o talla; después se puede corregir a mano.
  const props = (k: string) => (valores
    ? {
        value: valores[k] ?? "",
        onChange: (e: { target: { value: string } }) => {
          onCambio?.(k, e.target.value);
          if (k === "peso" || k === "talla") {
            const imc = calcularImc(k === "peso" ? e.target.value : valores.peso, k === "talla" ? e.target.value : valores.talla);
            if (imc) onCambio?.("imc", imc);
          }
        },
      }
    : { defaultValue: valoresIniciales?.[k] == null ? "" : String(valoresIniciales[k]) });
  // Formulario sin estado (ficha del paciente): al escribir peso o talla se actualiza el campo IMC directamente.
  function alEscribir(e: FormEvent<HTMLDivElement>) {
    if (valores) return;
    const campo = e.target as HTMLInputElement;
    if (campo.name !== "peso" && campo.name !== "talla") return;
    const leer = (k: string) => (document.getElementById(`${prefijo}-${k}`) as HTMLInputElement | null)?.value;
    const imc = calcularImc(leer("peso"), leer("talla"));
    const destino = document.getElementById(`${prefijo}-imc`) as HTMLInputElement | null;
    if (imc && destino) destino.value = imc;
  }
  const etiqueta = "mb-1 block text-xs font-medium text-stone-500";
  return (
    <div className="space-y-5" onInput={alEscribir}>
      <div>
        <h4 className="mb-2 text-sm font-semibold">Datos obligatorios</h4>
        <div className="grid grid-cols-3 gap-3">
          {MEDIDAS_OBLIGATORIAS.map(([k, n, u]) => (
            <div key={k}>
              <label htmlFor={`${prefijo}-${k}`} className={etiqueta}>{n}{u && ` (${u})`}</label>
              <input id={`${prefijo}-${k}`} name={k} type="number" step="any" min="0" required {...props(k)} className={clase} />
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-stone-500">El IMC se calcula solo con el peso y la talla; puedes corregirlo si lo necesitas.</p>
      </div>
      <div>
        <h4 className="mb-2 text-sm font-semibold">Datos opcionales</h4>
        <div className="grid grid-cols-2 gap-3">
          {MEDIDAS_OPCIONALES.map(([k, n, u]) => (
            <div key={k}>
              <label htmlFor={`${prefijo}-${k}`} className={etiqueta}>{n}{u && ` (${u})`}</label>
              {k === "complexion" ? (
                <select id={`${prefijo}-${k}`} name={k} {...props(k)} className={clase}>
                  <option value="">Sin especificar</option>
                  {COMPLEXIONES.map(([v, t]) => (
                    <option key={v} value={v}>{t}</option>
                  ))}
                </select>
              ) : (
                <input id={`${prefijo}-${k}`} name={k} type="number" step="any" min="0" {...props(k)} className={clase} />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
