"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Ventana from "@/components/Ventana";
import PanelEstadisticas from "@/components/PanelEstadisticas";
import DocumentosNutriologo from "@/components/DocumentosNutriologo";
import Bitacora from "@/components/Bitacora";

type Nutriologo = { id: string; nombre: string | null; apellido: string | null; celular: string | null; correo: string | null; escuela?: string | null; cedula?: string | null; carrera?: string | null; bloqueado?: boolean; motivo_bloqueo?: string | null; documentos?: number; pacientes: number };

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";
const botonPrincipal =
  "rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-60";
const botonSecundario =
  "rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-stone-900 transition hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700";

async function llamar(url: string, metodo: string, cuerpo?: unknown): Promise<{ ok: boolean; datos: Record<string, unknown> }> {
  try {
    const res = await fetch(url, { method: metodo, headers: cuerpo ? { "Content-Type": "application/json" } : undefined, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const datos = await res.json().catch(() => ({}));
    return { ok: res.ok, datos };
  } catch {
    return { ok: false, datos: { error: "No hay conexión. Inténtalo de nuevo." } };
  }
}

function Campo({ id, etiqueta, ...props }: { id: string; etiqueta: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{etiqueta}</label>
      <input id={id} name={id} className={inputClase} {...props} />
    </div>
  );
}

export default function HomeSuper() {
  const [supabase] = useState(() => createClient());
  const [lista, setLista] = useState<Nutriologo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [formulario, setFormulario] = useState<"nuevo" | Nutriologo | null>(null);
  const [eliminar, setEliminar] = useState<Nutriologo | null>(null);
  const [bloqueo, setBloqueo] = useState<Nutriologo | null>(null);
  const [motivoBloqueo, setMotivoBloqueo] = useState("");
  const [errorVentana, setErrorVentana] = useState("");
  const [archivosNuevos, setArchivosNuevos] = useState<File[]>([]);
  const [trabajando, setTrabajando] = useState(false);
  const [credencial, setCredencial] = useState<{ correo: string; contrasena: string } | null>(null);
  const [miClave, setMiClave] = useState(false);
  const [aviso, setAviso] = useState("");
  const [vista, setVista] = useState<"nutriologos" | "estadisticas" | "bitacora">("nutriologos");

  const cargar = useCallback(async () => {
    const r = await llamar("/api/nutriologos", "GET");
    if (r.ok) { setLista(r.datos.nutriologos as Nutriologo[]); setError(""); }
    else setError(String(r.datos.error ?? "No se pudo cargar la lista."));
    setCargando(false);
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(""), 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  async function confirmarBloqueo() {
    if (!bloqueo) return;
    const bloquear = !bloqueo.bloqueado;
    setTrabajando(true);
    setErrorVentana("");
    const r = await llamar(`/api/nutriologos/${bloqueo.id}`, "PATCH", { bloquear, motivo: motivoBloqueo });
    setTrabajando(false);
    if (!r.ok) return setErrorVentana(String(r.datos.error ?? "No se pudo guardar el cambio."));
    setBloqueo(null);
    setAviso(bloquear ? "Nutriólogo bloqueado." : "Nutriólogo desbloqueado.");
    void cargar();
  }

  async function salir() {
    await supabase.auth.signOut();
    window.location.assign("/start");
  }

  function agregarArchivos(lista: FileList | null) {
    if (!lista) return;
    const nuevos: File[] = [];
    for (const a of Array.from(lista)) {
      if (a.type !== "application/pdf" && !/\.pdf$/i.test(a.name)) { setErrorVentana("Solo se permiten archivos PDF."); continue; }
      if (a.size > 5 * 1024 * 1024) { setErrorVentana(`“${a.name}” pesa más de 5 MB.`); continue; }
      nuevos.push(a);
    }
    setArchivosNuevos((p) => [...p, ...nuevos].slice(0, 5));
  }

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const datos = Object.fromEntries(f.entries()) as Record<string, string>;
    const editando = formulario !== "nuevo" && formulario !== null ? formulario : null;
    setTrabajando(true);
    setErrorVentana("");
    const r = editando ? await llamar(`/api/nutriologos/${editando.id}`, "PATCH", datos) : await llamar("/api/nutriologos", "POST", datos);
    setTrabajando(false);
    if (!r.ok) return setErrorVentana(String(r.datos.error ?? "No se pudo guardar."));
    // Documentos elegidos al registrar: se suben ya con el nutriólogo creado.
    let fallidos = 0;
    if (!editando && archivosNuevos.length && typeof r.datos.id === "string") {
      for (const a of archivosNuevos) {
        const fd = new FormData();
        fd.append("archivo", a);
        fd.append("nutriologoId", r.datos.id);
        const ok = await fetch("/api/documentos-nutriologo", { method: "POST", body: fd }).then((x) => x.ok).catch(() => false);
        if (!ok) fallidos++;
      }
    }
    setArchivosNuevos([]);
    setFormulario(null);
    const mostroClave = !editando && Boolean(r.datos.contrasena);
    if (mostroClave) setCredencial({ correo: datos.correo.trim().toLowerCase(), contrasena: String(r.datos.contrasena) });
    if (fallidos) setAviso(`Nutriólogo creado, pero ${fallidos} documento(s) no se pudieron subir. Edítalo para volver a subirlos.`);
    else if (!mostroClave) setAviso(editando ? "Cambios guardados." : "Nutriólogo creado.");
    void cargar();
  }

  async function restablecer(n: Nutriologo) {
    setTrabajando(true);
    const r = await llamar(`/api/nutriologos/${n.id}`, "PATCH", { restablecer: true });
    setTrabajando(false);
    if (!r.ok) return setErrorVentana(String(r.datos.error ?? "No se pudo restablecer."));
    setFormulario(null);
    setCredencial({ correo: n.correo ?? "", contrasena: String(r.datos.contrasena) });
  }

  async function confirmarEliminar() {
    if (!eliminar) return;
    setTrabajando(true);
    setErrorVentana("");
    const r = await llamar(`/api/nutriologos/${eliminar.id}`, "DELETE");
    setTrabajando(false);
    if (!r.ok) return setErrorVentana(String(r.datos.error ?? "No se pudo eliminar."));
    setEliminar(null);
    setAviso("Nutriólogo eliminado.");
    void cargar();
  }

  const nombre = (n: Nutriologo) => `${n.nombre ?? ""} ${n.apellido ?? ""}`.trim() || "Sin nombre";
  const editando = formulario && formulario !== "nuevo" ? formulario : null;

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-5 py-5">
        <div>
          <span className="text-xl font-semibold text-emerald-700">Amara</span>
          <span className="ml-2 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">Supernutriólogo</span>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setMiClave(true)} className={botonSecundario}>Mi contraseña</button>
          <button onClick={salir} className={botonSecundario}>Cerrar sesión</button>
        </div>
      </header>

      <nav aria-label="Secciones" className="mx-auto flex max-w-4xl gap-2 px-5 pb-4">
        {([["nutriologos", "Nutriólogos"], ["estadisticas", "Estadísticas"], ["bitacora", "Bitácora"]] as const).map(([k, t]) => (
          <button key={k} onClick={() => setVista(k)} aria-current={vista === k ? "page" : undefined} className={`rounded-xl px-4 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${vista === k ? "bg-emerald-700 text-white" : "border border-stone-200 bg-white hover:border-emerald-700 hover:text-emerald-700"}`}>{t}</button>
        ))}
      </nav>

      {vista === "estadisticas" && (
        <main className="mx-auto max-w-4xl px-5 pb-16">
          <h1 className="mb-4 text-2xl font-semibold">Estadísticas generales</h1>
          <PanelEstadisticas />
        </main>
      )}

      {vista === "bitacora" && (
        <main className="mx-auto max-w-4xl px-5 pb-16">
          <h1 className="mb-4 text-2xl font-semibold">Bitácora de acciones</h1>
          <Bitacora nutriologos={lista} />
        </main>
      )}

      {vista === "nutriologos" && (
      <main className="mx-auto max-w-4xl px-5 pb-16">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Nutriólogos</h1>
            <p className="text-sm text-stone-500">Crea, edita, bloquea y elimina las cuentas de los nutriólogos.</p>
          </div>
          <button onClick={() => { setErrorVentana(""); setArchivosNuevos([]); setFormulario("nuevo"); }} className={botonPrincipal}>+ Nuevo nutriólogo</button>
        </div>

        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
        {cargando ? (
          <p className="text-stone-500">Cargando...</p>
        ) : lista.length === 0 && !error ? (
          <p className="rounded-2xl border border-stone-200 bg-white p-6 text-stone-500">Aún no hay nutriólogos. Crea el primero con “Nuevo nutriólogo”.</p>
        ) : (
          <ul className="space-y-3">
            {lista.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="min-w-0">
                  <p className="font-semibold">{nombre(n)}{n.bloqueado && <span className="ml-2 rounded-full bg-red-50 px-2.5 py-0.5 align-middle text-xs font-semibold text-red-500">Bloqueado</span>}</p>
                  <p className="truncate text-sm text-stone-500">{n.correo} · {n.celular}</p>
                  <p className="text-sm text-stone-500">{n.escuela ? `${n.escuela} · ` : "Sin escuela registrada · "}{n.cedula ? `Cédula ${n.cedula} · ` : "Sin cédula · "}{n.documentos ?? 0} {n.documentos === 1 ? "documento" : "documentos"} · {n.pacientes} {n.pacientes === 1 ? "paciente" : "pacientes"}</p>
                  {n.bloqueado && n.motivo_bloqueo && <p className="text-sm text-red-500">Motivo del bloqueo: {n.motivo_bloqueo}</p>}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { setErrorVentana(""); setFormulario(n); }} className={botonSecundario}>Editar</button>
                  <button onClick={() => { setErrorVentana(""); setMotivoBloqueo(""); setBloqueo(n); }} className={botonSecundario}>{n.bloqueado ? "Desbloquear" : "Bloquear"}</button>
                  <button onClick={() => { setErrorVentana(""); setEliminar(n); }} className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-500 transition hover:border-red-500 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500">Eliminar</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
      )}

      {formulario && (
        <Ventana titulo={editando ? "Editar nutriólogo" : "Nuevo nutriólogo"} onClose={() => setFormulario(null)}>
          <form key={editando?.id ?? "nuevo"} onSubmit={guardar} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo id="nombre" etiqueta="Nombre" required defaultValue={editando?.nombre ?? ""} autoComplete="off" />
              <Campo id="apellido" etiqueta="Apellido" required defaultValue={editando?.apellido ?? ""} autoComplete="off" />
            </div>
            <Campo id="celular" etiqueta="Celular" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} title="10 dígitos, solo números" required defaultValue={editando?.celular ?? ""} onInput={(e) => { e.currentTarget.value = e.currentTarget.value.replace(/\D/g, ""); }} />
            <Campo id="correo" etiqueta="Correo electrónico" type="email" required defaultValue={editando?.correo ?? ""} autoComplete="off" />
            <Campo id="escuela" etiqueta="Escuela donde realizó sus estudios" required minLength={3} maxLength={120} placeholder="Nombre de la universidad o escuela" defaultValue={editando?.escuela ?? ""} autoComplete="off" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo id="carrera" etiqueta="Carrera estudiada" required minLength={3} maxLength={120} placeholder="Ej. Licenciatura en Nutrición" defaultValue={editando?.carrera ?? ""} autoComplete="off" />
              <Campo id="cedula" etiqueta="Cédula profesional" pattern="[A-Za-z0-9]{5,15}" minLength={5} maxLength={15} title="Letras y números, de 5 a 15 caracteres" required defaultValue={editando?.cedula ?? ""} autoComplete="off" onInput={(e) => { e.currentTarget.value = e.currentTarget.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase(); }} />
            </div>
            {!editando && (
              <div className="rounded-xl border border-stone-200 p-4">
                <h3 className="font-semibold">Documentos (opcional)</h3>
                <p className="mt-1 text-sm text-stone-500">Cédula, título u otros. Solo PDF, hasta 5 archivos de máximo 5 MB. Solo tú puedes subirlos; el nutriólogo únicamente los ve.</p>
                {archivosNuevos.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm">
                    {archivosNuevos.map((a, i) => (
                      <li key={`${a.name}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2">
                        <span className="min-w-0 truncate">{a.name}</span>
                        <button type="button" onClick={() => setArchivosNuevos((p) => p.filter((_, j) => j !== i))} aria-label={`Quitar ${a.name}`} className="font-semibold text-red-500 hover:underline">Quitar</button>
                      </li>
                    ))}
                  </ul>
                )}
                {archivosNuevos.length < 5 && (
                  <label className="mt-3 inline-block cursor-pointer rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold transition focus-within:ring-2 hover:border-emerald-700 hover:text-emerald-700">
                    + Agregar PDF
                    <input type="file" accept="application/pdf,.pdf" multiple className="sr-only" onChange={(e) => { agregarArchivos(e.target.files); e.target.value = ""; }} />
                  </label>
                )}
              </div>
            )}
            {!editando && (
              <div>
                <Campo id="contrasena" etiqueta="Contraseña (opcional)" type="text" minLength={10} autoComplete="off" />
                <p className="mt-1 text-xs text-stone-500">Si la dejas vacía, el sistema genera una y te la muestra una sola vez.</p>
              </div>
            )}
            {editando && <div className="rounded-xl border border-stone-200 p-4"><DocumentosNutriologo nutriologoId={editando.id} /></div>}
            {errorVentana && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{errorVentana}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={trabajando} className={botonPrincipal}>{trabajando ? "Guardando..." : "Guardar"}</button>
              {editando && <button type="button" disabled={trabajando} onClick={() => restablecer(editando)} className={botonSecundario}>Restablecer contraseña</button>}
            </div>
          </form>
        </Ventana>
      )}

      {bloqueo && (
        <Ventana titulo={bloqueo.bloqueado ? "Desbloquear nutriólogo" : "Bloquear nutriólogo"} onClose={() => setBloqueo(null)}>
          {bloqueo.bloqueado ? (
            <p className="text-sm">¿Desbloquear a <strong>{nombre(bloqueo)}</strong> ({bloqueo.correo})? Podrá volver a entrar y trabajar con sus pacientes.</p>
          ) : (
            <>
              <p className="text-sm">¿Bloquear a <strong>{nombre(bloqueo)}</strong> ({bloqueo.correo})? Perderá el acceso de inmediato, aunque tenga la sesión abierta. Sus pacientes, citas y dietas se conservan, y puedes desbloquearlo cuando quieras.</p>
              <label htmlFor="motivo-bloqueo" className="mb-1 mt-4 block text-sm font-medium">Motivo (opcional, solo lo ves tú)</label>
              <input id="motivo-bloqueo" value={motivoBloqueo} onChange={(e) => setMotivoBloqueo(e.target.value)} maxLength={300} className={inputClase} autoComplete="off" />
            </>
          )}
          {errorVentana && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{errorVentana}</p>}
          <div className="mt-4 flex gap-2">
            <button onClick={confirmarBloqueo} disabled={trabajando} className={bloqueo.bloqueado ? botonPrincipal : "rounded-xl bg-red-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-60"}>{trabajando ? "Guardando..." : bloqueo.bloqueado ? "Sí, desbloquear" : "Sí, bloquear"}</button>
            <button onClick={() => setBloqueo(null)} className={botonSecundario}>Cancelar</button>
          </div>
        </Ventana>
      )}

      {eliminar && (
        <Ventana titulo="Eliminar nutriólogo" onClose={() => setEliminar(null)}>
          <p className="text-sm">¿Eliminar la cuenta de <strong>{nombre(eliminar)}</strong> ({eliminar.correo})? Esta acción no se puede deshacer.</p>
          {errorVentana && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{errorVentana}</p>}
          <div className="mt-4 flex gap-2">
            <button onClick={confirmarEliminar} disabled={trabajando} className="rounded-xl bg-red-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-60">{trabajando ? "Eliminando..." : "Sí, eliminar"}</button>
            <button onClick={() => setEliminar(null)} className={botonSecundario}>Cancelar</button>
          </div>
        </Ventana>
      )}

      {credencial && (
        <Ventana titulo="Contraseña generada" onClose={() => setCredencial(null)}>
          <p className="text-sm">Entrégala al nutriólogo por un medio seguro. <strong>No se volverá a mostrar.</strong></p>
          <dl className="mt-3 space-y-2 rounded-xl bg-stone-50 p-4 text-sm">
            <div><dt className="text-stone-500">Correo</dt><dd className="font-semibold">{credencial.correo}</dd></div>
            <div><dt className="text-stone-500">Contraseña</dt><dd className="select-all break-all font-mono text-base font-semibold">{credencial.contrasena}</dd></div>
          </dl>
          <div className="mt-4 flex gap-2">
            <button onClick={() => { void navigator.clipboard?.writeText(credencial.contrasena).then(() => setAviso("Contraseña copiada.")).catch(() => {}); }} className={botonPrincipal}>Copiar contraseña</button>
            <button onClick={() => setCredencial(null)} className={botonSecundario}>Listo</button>
          </div>
        </Ventana>
      )}

      {miClave && <CambiarMiClave onClose={() => setMiClave(false)} onListo={() => { setMiClave(false); setAviso("Contraseña actualizada."); }} />}

      {aviso && <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-xl bg-stone-900 px-5 py-3 text-sm font-medium text-white shadow-lg">{aviso}</div>}
    </div>
  );
}

function CambiarMiClave({ onClose, onListo }: { onClose: () => void; onListo: () => void }) {
  const [supabase] = useState(() => createClient());
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const nueva = String(f.get("nueva"));
    if (nueva.length < 10) return setError("La contraseña debe tener al menos 10 caracteres.");
    if (nueva !== f.get("confirmar")) return setError("Las contraseñas no coinciden.");
    setGuardando(true);
    setError("");
    const { error: err } = await supabase.auth.updateUser({ password: nueva });
    setGuardando(false);
    if (err) setError("No se pudo cambiar la contraseña. Inténtalo de nuevo.");
    else onListo();
  }

  return (
    <Ventana titulo="Cambiar mi contraseña" onClose={onClose}>
      <form onSubmit={enviar} className="space-y-4">
        <Campo id="nueva" etiqueta="Contraseña nueva" type="password" required minLength={10} autoComplete="new-password" />
        <Campo id="confirmar" etiqueta="Confirmar contraseña" type="password" required minLength={10} autoComplete="new-password" />
        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
        <button type="submit" disabled={guardando} className={botonPrincipal}>{guardando ? "Guardando..." : "Guardar"}</button>
      </form>
    </Ventana>
  );
}
