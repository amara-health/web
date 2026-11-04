import type { Frecuencia } from "@/lib/historia";

const NOTA = "C y T = cereales y tubérculos · s/g = sin grasa · c/g = con grasa";

// Tabla para capturar la frecuencia de consumo por grupos de alimentos.
export function TablaFrecuencia({ filas, onCambio, clase }: { filas: Frecuencia[]; onCambio: (i: number, campo: "veces" | "cuales", valor: string) => void; clase: string }) {
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-stone-200">
        <table className="w-full min-w-[34rem] border-collapse text-sm">
          <thead className="bg-emerald-50 text-left">
            <tr>
              <th scope="col" className="px-3 py-2 font-semibold">Grupo de alimentos</th>
              <th scope="col" className="px-3 py-2 font-semibold">Veces por mes/sem</th>
              <th scope="col" className="px-3 py-2 font-semibold">Cuáles</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={f.grupo} className="border-t border-stone-200">
                <th scope="row" className="px-3 py-1.5 text-left font-medium">{f.grupo}</th>
                <td className="px-2 py-1.5">
                  <input aria-label={`${f.grupo}: veces por mes o semana`} value={f.veces} maxLength={40} onChange={(e) => onCambio(i, "veces", e.target.value)} className={`${clase} !px-3 !py-2 !text-sm`} />
                </td>
                <td className="px-2 py-1.5">
                  <input aria-label={`${f.grupo}: cuáles`} value={f.cuales} maxLength={200} onChange={(e) => onCambio(i, "cuales", e.target.value)} className={`${clase} !px-3 !py-2 !text-sm`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-stone-500">{NOTA}</p>
    </div>
  );
}

// La misma tabla, solo lectura: muestra únicamente los grupos que tienen datos.
export function FrecuenciaLectura({ filas }: { filas: Frecuencia[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200">
      <table className="w-full min-w-[28rem] border-collapse text-sm">
        <thead className="bg-emerald-50 text-left">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">Grupo de alimentos</th>
            <th scope="col" className="px-3 py-2 font-semibold">Veces por mes/sem</th>
            <th scope="col" className="px-3 py-2 font-semibold">Cuáles</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.grupo} className="border-t border-stone-200 align-top">
              <th scope="row" className="px-3 py-1.5 text-left font-medium">{f.grupo}</th>
              <td className="px-3 py-1.5 [overflow-wrap:anywhere]">{f.veces}</td>
              <td className="px-3 py-1.5 [overflow-wrap:anywhere]">{f.cuales}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
