"use client";

import { useCallback, useEffect, useState } from "react";

type Registro = {
  id: number; creado_en: string; actor_rol: string | null; actor_nombre: string | null;
  nutriologo_id: string | null; nutriologo_nombre: string | null; cliente_codigo: string | null;
  entidad: string; accion: string; detalle: Record<string, unknown> | null;
};
type Nutri = { id: string; nombre: string | null; apellido: string | null };

const ENTIDADES: [string, string][] = [["", "Todo"], ["paciente", "Pacientes"], ["cita", "Citas"], ["dieta", "Dietas"], ["medidas", "Medidas"], ["nutriologo", "Nutriólogos"], ["documento", "Documentos"]];
const ROLES: Record<string, string> = { supernutriologo: "Supernutriólogo", nutriologo: "Nutriólogo", cliente: "Paciente", sistema: "Sistema" };
const ETIQUETAS: Record<string, string> = {
  nombre: "nombre", apellido: "apellido", fecha_nacimiento: "fecha de nacimiento", genero: "género", colonia: "colonia", municipio: "municipio", codigo_postal: "código postal",
  telefono: "teléfono", correo: "correo", estado_civil: "estado civil", motivo_consulta: "motivo de consulta", historia: "historia clínica", celular: "celular", escuela: "escuela", cedula: "cédula profesional", carrera: "carrera",
  fecha_hora: "fecha y hora", monto: "monto", pago_metodo: "método de pago", pago_estado: "estado del pago", estado: "estado", link_cobro: "enlace de cobro", contenido: "contenido",
  nombre_dieta: "nombre", activa: "activa", peso: "peso", talla: "talla", imc: "IMC", sin_cambios: "sin cambios",
};
const ESTADOS: Record<string, string> = { programada: "programada", en_proceso: "en proceso", concluida: "concluida", cancelada: "cancelada" };
const etiqueta = (c: string) => ETIQUETAS[c] ?? c.replace(/_/g, " ");
const fechaCorta = (v: unknown) => { const d = new Date(String(v)); return isNaN(d.getTime()) ? String(v) : d.toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); };

// Texto corto con lo que el registro guardó (nunca datos clínicos: solo nombres de campos, estados, fechas y montos).
function detalleTexto(r: Registro): string {
  const d = r.detalle ?? {};
  const partes: string[] = [];
  if (Array.isArray(d.campos) && d.campos.length) partes.push(`Campos: ${(d.campos as string[]).map(etiqueta).join(", ")}`);
  if (d.de && d.a && r.entidad === "cita" && /fecha|Reprogramó/.test(r.accion)) partes.push(`De ${fechaCorta(d.de)} a ${fechaCorta(d.a)}`);
  else if (d.de && d.a) partes.push(`De ${ESTADOS[String(d.de)] ?? d.de} a ${ESTADOS[String(d.a)] ?? d.a}`);
  if (d.fecha_hora) partes.push(`Cita: ${fechaCorta(d.fecha_hora)}`);
  if (d.motivo) partes.push(`Motivo: ${String(d.motivo)}`);
  if (d.monto) partes.push(`Monto: $${Number(d.monto).toLocaleString("es-MX")}`);
  if (d.metodo) partes.push(`Método: ${String(d.metodo)}`);
  if (d.estrellas) partes.push(`${d.estrellas} de 5 estrellas`);
  if (d.kcal) partes.push(`${d.kcal} kcal`);
  if (d.tipo) partes.push(d.tipo === "inicio" ? "Medidas de inicio" : "Medidas de seguimiento");
  if (d.nombre) partes.push(String(d.nombre));
  if (d.contrasena) partes.push(`Contraseña ${String(d.contrasena)}`);
  return partes.join(" · ");
}

const selector = "rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";

export default function Bitacora({ nutriologos }: { nutriologos: Nutri[] }) {
  const [filtros, setFiltros] = useState({ nutriologo: "", entidad: "", desde: "", hasta: "" });
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const cargar = useCallback(async (f: typeof filtros, antes?: number) => {
    setCargando(true);
    const q = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && q.set(k, v));
    if (antes) q.set("antes", String(antes));
    try {
      const res = await fetch(`/api/bitacora?${q}`, { cache: "no-store" });
      const datos = await res.json().catch(() => ({}));
      if (!res.ok) { setError(String(datos.error ?? "No se pudo cargar la bitácora.")); }
      else { setError(""); setRegistros((prev) => (antes ? [...prev, ...datos.registros] : datos.registros)); setHayMas(!!datos.hayMas); }
    } catch { setError("No hay conexión. Inténtalo de nuevo."); }
    setCargando(false);
  }, []);
  useEffect(() => { void cargar(filtros); }, [filtros, cargar]);

  const cambiar = (k: keyof typeof filtros, v: string) => setFiltros((f) => ({ ...f, [k]: v }));
  const nombre = (n: Nutri) => [n.nombre, n.apellido].filter(Boolean).join(" ") || "Sin nombre";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <label className="text-sm font-medium">Nutriólogo
          <select value={filtros.nutriologo} onChange={(e) => cambiar("nutriologo", e.target.value)} className={`${selector} mt-1 block`}>
            <option value="">Todos</option>
            {nutriologos.map((n) => <option key={n.id} value={n.id}>{nombre(n)}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Tipo
          <select value={filtros.entidad} onChange={(e) => cambiar("entidad", e.target.value)} className={`${selector} mt-1 block`}>
            {ENTIDADES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Desde
          <input type="date" value={filtros.desde} max={filtros.hasta || undefined} onChange={(e) => cambiar("desde", e.target.value)} className={`${selector} mt-1 block`} />
        </label>
        <label className="text-sm font-medium">Hasta
          <input type="date" value={filtros.hasta} min={filtros.desde || undefined} onChange={(e) => cambiar("hasta", e.target.value)} className={`${selector} mt-1 block`} />
        </label>
        {(filtros.nutriologo || filtros.entidad || filtros.desde || filtros.hasta) && (
          <button onClick={() => setFiltros({ nutriologo: "", entidad: "", desde: "", hasta: "" })} className="rounded-xl border border-stone-200 px-3 py-2 text-sm font-semibold hover:border-emerald-700 hover:text-emerald-700">Quitar filtros</button>
        )}
      </div>

      <p className="mb-3 text-xs text-stone-500">Se registra quién hizo cada acción y cuándo. Por privacidad no se guardan nombres, datos de contacto ni valores clínicos de pacientes: a cada paciente se le identifica con un código corto.</p>

      {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}

      {registros.length === 0 && !cargando && !error ? (
        <p className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-stone-500">No hay acciones registradas con estos filtros.</p>
      ) : (
        <ul className="space-y-2">
          {registros.map((r) => {
            const det = detalleTexto(r);
            const quien = r.actor_rol === "cliente" ? `Paciente${r.cliente_codigo ? ` ${r.cliente_codigo}` : ""}` : r.actor_nombre ?? ROLES[r.actor_rol ?? "sistema"] ?? "Sistema";
            return (
              <li key={r.id} className="rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="font-semibold">{r.accion}</p>
                  <time className="text-xs text-stone-500" dateTime={r.creado_en}>{fechaCorta(r.creado_en)}</time>
                </div>
                <p className="text-sm text-stone-600">
                  {quien} <span className="text-stone-400">· {ROLES[r.actor_rol ?? "sistema"] ?? r.actor_rol}</span>
                  {r.nutriologo_nombre && r.actor_rol !== "nutriologo" && r.entidad !== "nutriologo" ? <> · Nutriólogo: {r.nutriologo_nombre}</> : null}
                  {r.entidad === "nutriologo" && r.nutriologo_nombre && r.actor_nombre !== r.nutriologo_nombre ? <> · Sobre: {r.nutriologo_nombre}</> : null}
                  {r.cliente_codigo && r.actor_rol !== "cliente" ? <> · Paciente {r.cliente_codigo}</> : null}
                </p>
                {det && <p className="mt-0.5 text-sm text-stone-500">{det}</p>}
              </li>
            );
          })}
        </ul>
      )}

      {cargando && <p className="mt-3 text-center text-sm text-stone-500" role="status">Cargando...</p>}
      {hayMas && !cargando && (
        <div className="mt-4 text-center">
          <button onClick={() => void cargar(filtros, registros[registros.length - 1]?.id)} className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold hover:border-emerald-700 hover:text-emerald-700">Cargar más</button>
        </div>
      )}
    </div>
  );
}
