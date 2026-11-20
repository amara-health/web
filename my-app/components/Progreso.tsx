"use client";

import type { Metrica } from "@/lib/medidas";

const OJO = "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z";
const OJO_OCULTO = "M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.6C3.9 9.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2";

export function Dona({ m }: { m: Metrica }) {
  const delta = m.act - m.ini;
  const pct = (delta / m.ini) * 100;
  const bien = (m.mejor === "baja") === delta < 0;
  const r = 34;
  const c = 2 * Math.PI * r;
  const lleno = Math.max(Math.min(Math.abs(pct), 100), 2);
  return (
    <div className="flex flex-col items-center rounded-2xl border border-stone-200 p-3 text-center">
      <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" className="stroke-stone-100" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(lleno / 100) * c} ${c}`} className={delta === 0 || bien ? "stroke-emerald-700" : "stroke-orange-500"} />
      </svg>
      <p className="mt-2 text-sm font-semibold">{m.n}</p>
      <p className="text-sm text-stone-500">
        {delta > 0 ? "+" : ""}
        {delta.toFixed(1)} {m.u} ({pct.toFixed(1)}%)
      </p>
    </div>
  );
}

export function Donas({ metricas }: { metricas: Metrica[] }) {
  if (!metricas.length) {
    return <p className="rounded-xl bg-emerald-50 p-4 text-stone-500">Todavía no hay medidas registradas para mostrar el progreso.</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      {metricas.map((m) => (
        <Dona key={m.n} m={m} />
      ))}
    </div>
  );
}

export function TablaDatos({ metricas }: { metricas: Metrica[] }) {
  if (!metricas.length) return <p className="rounded-xl bg-emerald-50 p-4 text-stone-500">Todavía no hay datos registrados.</p>;
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-stone-500">
        <tr>
          <th className="py-2 font-medium">Medida</th>
          <th className="py-2 font-medium">Inicio</th>
          <th className="py-2 font-medium">Actual</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-stone-200">
        {metricas.map((m) => (
          <tr key={m.n}>
            <td className="py-2 font-semibold">{m.n}</td>
            <td className="py-2">{m.sinInicio ? "—" : `${m.ini} ${m.u}`}</td>
            <td className="py-2">{m.sinActual ? "—" : `${m.act} ${m.u}`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Botón flotante: icono de "datos ocultos" y, al activarlo, "datos visibles".
export function BotonOjo({ visible, onClick }: { visible: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={visible ? "Ocultar datos" : "Ver datos"}
      className="fixed bottom-6 right-6 z-[70] rounded-full bg-stone-900 p-4 text-white shadow-lg hover:bg-stone-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={visible ? OJO : OJO_OCULTO} />
      </svg>
    </button>
  );
}
