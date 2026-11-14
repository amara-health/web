"use client";

import { useEffect, useState } from "react";
import type { Barra, Estadisticas } from "@/lib/estadisticas";

const numero = (n: number) => n.toLocaleString("es-MX");
const conSigno = (n: number | null, u: string) => (n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("es-MX")} ${u}`);

function Tarjeta({ titulo, valor, nota }: { titulo: string; valor: string; nota?: string }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-stone-500">{titulo}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-stone-500">{nota}</p>}
    </div>
  );
}

// Lista de barras horizontales de un solo color: la longitud es la cantidad. Un grupo con menos de 5 casos no muestra número.
function Barras({ titulo, datos, vacio = "Aún no hay datos suficientes." }: { titulo: string; datos: Barra[]; vacio?: string }) {
  const max = Math.max(1, ...datos.map((d) => d.n ?? 0));
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <h3 className="text-base font-semibold">{titulo}</h3>
      {datos.length === 0 ? (
        <p className="mt-3 text-sm text-stone-500">{vacio}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {datos.map((d) => (
            <li key={d.etiqueta} title={d.n == null ? `${d.etiqueta}: menos de 5` : `${d.etiqueta}: ${d.n}`}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 [overflow-wrap:anywhere]">{d.etiqueta}</span>
                <span className="shrink-0 font-semibold tabular-nums text-stone-500">{d.n == null ? "<5" : numero(d.n)}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-stone-100" aria-hidden>
                <div className="h-2 rounded-r-[4px] rounded-l-full bg-emerald-700" style={{ width: `${d.n == null ? 0 : Math.max(3, (d.n / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function PanelEstadisticas() {
  const [e, setE] = useState<Estadisticas | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let activo = true;
    fetch("/api/estadisticas")
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!activo) return;
        if (r.ok) setE(j as Estadisticas);
        else setError(String(j.error ?? "No se pudieron cargar las estadísticas."));
      })
      .catch(() => activo && setError("No hay conexión. Inténtalo de nuevo."));
    return () => { activo = false; };
  }, []);

  if (error) return <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>;
  if (!e) return <div role="status" aria-label="Cargando" className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-50 border-t-emerald-700" /></div>;

  const t = e.totales;
  const r = e.resultados;
  return (
    <div className="space-y-6">
      <p className="text-sm text-stone-500">Datos agregados de todos los pacientes: sin nombres ni datos de contacto. Los grupos con menos de {e.minimo} casos se ocultan (“&lt;{e.minimo}”).</p>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Tarjeta titulo="Nutriólogos" valor={numero(t.nutriologos)} />
        <Tarjeta titulo="Pacientes" valor={numero(t.pacientes)} />
        <Tarjeta titulo="Citas concluidas" valor={numero(t.citasConcluidas)} />
        <Tarjeta titulo="Satisfacción promedio" valor={t.satisfaccion == null ? "—" : `${t.satisfaccion.toLocaleString("es-MX", { minimumFractionDigits: 2 })} ★`} nota={t.satisfaccion == null ? `Se necesitan ${e.minimo} calificaciones (hay ${t.calificadas})` : `${numero(t.calificadas)} calificaciones de 5`} />
        <Tarjeta titulo="Asistencia" valor={t.asistencia == null ? "—" : `${t.asistencia} %`} nota="Citas concluidas entre concluidas y canceladas" />
        <Tarjeta titulo="Dietas asignadas" valor={numero(t.dietas)} nota={e.dietas.kcal ? `Promedio ${numero(e.dietas.kcal)} kcal` : undefined} />
      </div>

      {e.pocos ? (
        <p className="rounded-2xl border border-stone-200 bg-emerald-50 p-5 text-stone-500">Hay menos de {e.minimo} pacientes registrados. Para proteger su privacidad, el detalle por edad, género, salud y resultados se muestra cuando haya al menos {e.minimo}.</p>
      ) : (
        <>
          <h2 className="text-lg font-semibold">Quiénes son los pacientes</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Barras titulo="Edad" datos={e.perfil.edad} />
            <Barras titulo="Género" datos={e.perfil.genero} />
            <Barras titulo="Estado civil" datos={e.perfil.estadoCivil} />
            <Barras titulo="IMC al iniciar" datos={e.salud.imcInicio} vacio="Aún no hay mediciones de inicio." />
          </div>

          <h2 className="text-lg font-semibold">Salud</h2>
          <Barras titulo="Condiciones más frecuentes" datos={e.salud.condiciones} vacio="Aún no hay condiciones registradas." />

          <h2 className="text-lg font-semibold">Resultados</h2>
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-semibold">Cambio promedio entre la primera medición y la más reciente</h3>
            {r.peso == null && r.imc == null ? (
              <p className="mt-3 text-sm text-stone-500">Se necesitan al menos {e.minimo} pacientes con dos mediciones (hay {r.n}).</p>
            ) : (
              <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                <div><dt className="text-sm text-stone-500">Peso</dt><dd className="text-xl font-semibold tabular-nums">{conSigno(r.peso, "kg")}</dd></div>
                <div><dt className="text-sm text-stone-500">IMC</dt><dd className="text-xl font-semibold tabular-nums">{conSigno(r.imc, "")}</dd></div>
                <div><dt className="text-sm text-stone-500">Cintura</dt><dd className="text-xl font-semibold tabular-nums">{conSigno(r.cintura, "cm")}</dd></div>
                <div><dt className="text-sm text-stone-500">Tiempo entre mediciones</dt><dd className="text-xl font-semibold tabular-nums">{r.semanas == null ? "—" : `${numero(r.semanas)} sem.`}</dd></div>
              </dl>
            )}
            <p className="mt-2 text-xs text-stone-500">Base: {numero(r.n)} pacientes con dos o más mediciones.</p>
          </section>

          <h2 className="text-lg font-semibold">Dietas</h2>
          <div className="grid gap-4 md:grid-cols-3">
            <Barras titulo="Objetivo" datos={e.dietas.objetivos} vacio="Se registra en las dietas nuevas." />
            <Barras titulo="Tiempos de comida" datos={e.dietas.tiempos} vacio="Se registra en las dietas nuevas." />
            <Barras titulo="Colaciones" datos={e.dietas.colaciones} vacio="Se registra en las dietas nuevas." />
          </div>
        </>
      )}

      <h2 className="text-lg font-semibold">Citas</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <Barras titulo="Estado de las citas" datos={e.citas.estados} />
        <Barras titulo="Calificaciones" datos={e.citas.calificaciones} vacio="Todavía no hay calificaciones." />
      </div>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-semibold">Por nutriólogo</h3>
        {e.citas.porNutriologo.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">Aún no hay nutriólogos.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <caption className="sr-only">Citas concluidas y satisfacción promedio por nutriólogo</caption>
              <thead><tr className="border-b border-stone-200 text-stone-500"><th scope="col" className="py-2 font-medium">Nutriólogo</th><th scope="col" className="py-2 text-right font-medium">Citas concluidas</th><th scope="col" className="py-2 text-right font-medium">Satisfacción</th></tr></thead>
              <tbody>
                {e.citas.porNutriologo.map((n) => (
                  <tr key={n.nombre} className="border-b border-stone-100 last:border-0">
                    <th scope="row" className="py-2 font-normal">{n.nombre}</th>
                    <td className="py-2 text-right tabular-nums">{numero(n.concluidas)}</td>
                    <td className="py-2 text-right tabular-nums">{n.promedio == null ? <span className="text-stone-500" title={`Se necesitan ${e.minimo} calificaciones`}>—</span> : `${n.promedio.toLocaleString("es-MX", { minimumFractionDigits: 2 })} ★ (${n.calificadas})`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-stone-500">La satisfacción se muestra con al menos {e.minimo} calificaciones.</p>
      </section>
    </div>
  );
}
