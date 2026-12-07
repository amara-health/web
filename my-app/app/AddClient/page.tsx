"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BloqueSalud } from "@/components/CamposSalud";
import { TablaFrecuencia } from "@/components/TablaFrecuencia";
import { ANALISIS_VACIO, FRECUENCIA_VACIA, MAX_ANALISIS, MAX_PDF_BYTES, MAX_PDF_TOTAL, SECCIONES, limpiarAnalisis, slug, type Analisis, type Frecuencia } from "@/lib/historia";

// Si algún análisis lleva PDF, se envía como multipart: "datos" (JSON) + "pdf_<posición del análisis>".
async function guardarCliente(datos: Record<string, unknown>, pdfs: Map<number, File> = new Map()): Promise<{ contrasena?: string; correo?: { enviado: boolean; direccion: string; limite: boolean }; error?: string }> {
  try {
    let init: RequestInit;
    if (pdfs.size) {
      const fd = new FormData();
      fd.append("datos", JSON.stringify(datos));
      for (const [i, f] of pdfs) fd.append(`pdf_${i}`, f, f.name);
      init = { method: "POST", body: fd };
    } else {
      init = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) };
    }
    const res = await fetch("/api/clientes", init);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { error: json.error ?? "No pudimos guardar al paciente. Inténtalo de nuevo." };
    if (json.acceso === "correo") return { correo: { enviado: !!json.correoEnviado, direccion: String(json.correo ?? ""), limite: !!json.limite } };
    return { contrasena: json.contrasenaTemporal };
  } catch {
    return { error: "No pudimos conectar con el servidor. Revisa tu conexión." };
  }
}

// Deja pasar solo números en campos de teléfono.
const soloDigitos = (e: React.FormEvent<HTMLInputElement>) => {
  e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "");
};

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";

export default function AddClient() {
  const router = useRouter();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [correoAcceso, setCorreoAcceso] = useState<{ enviado: boolean; direccion: string; limite: boolean } | null>(null);
  const [analisis, setAnalisis] = useState<Analisis[]>([]);
  const [pdfsAnalisis, setPdfsAnalisis] = useState<(File | null)[]>([]); // un PDF opcional por análisis, en la misma posición
  const [condiciones, setCondiciones] = useState<string[]>([]);
  const [alergias, setAlergias] = useState<string[]>([]);
  const [intolerancias, setIntolerancias] = useState<string[]>([]);
  const [frecuencia, setFrecuencia] = useState<Frecuencia[]>(FRECUENCIA_VACIA);
  const [version, setVersion] = useState(0); // cambia al terminar un alta: fuerza un formulario nuevo y vacío

  const cambiarAnalisis = (i: number, campo: keyof Analisis, valor: string) => setAnalisis((l) => l.map((a, j) => (j === i ? { ...a, [campo]: valor } : a)));

  async function copiar() {
    try {
      await navigator.clipboard.writeText(contrasena);
      setAviso("Contraseña copiada");
      setTimeout(() => setAviso(""), 2500);
    } catch {
      setAviso("No se pudo copiar; anótala manualmente");
    }
  }

  // Deja la pantalla lista para un paciente nuevo antes de salir (Next puede conservar el estado de esta página al volver).
  function terminar() {
    setContrasena("");
    setCorreoAcceso(null);
    setAnalisis([]);
    setPdfsAnalisis([]);
    setCondiciones([]);
    setAlergias([]);
    setIntolerancias([]);
    setFrecuencia(FRECUENCIA_VACIA);
    setError("");
    setAviso("");
    setVersion((v) => v + 1);
    router.push("/MisPacientes");
  }

  // Borra solo lo que ya se escribió o eligió en la sección de datos generales (los campos son no controlados, así que se vacían en el DOM).
  function limpiarCampos(e: React.MouseEvent<HTMLButtonElement>) {
    const zona = e.currentTarget.closest("[data-limpiable]");
    if (!zona) return;
    zona.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select").forEach((el) => {
      if (el instanceof HTMLSelectElement) el.selectedIndex = 0; // vuelve a "Selecciona una opción"
      else if (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox")) el.checked = false;
      else el.value = "";
    });
    setError("");
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos: Record<string, unknown> = Object.fromEntries(new FormData(e.currentTarget).entries());
    // Una fila sin datos ni PDF se ignora; una fila con PDF debe traer parámetro y resultado.
    const filas = analisis.map((a, i) => ({ a, pdf: pdfsAnalisis[i] ?? null })).filter(({ a, pdf }) => pdf || Object.values(a).some((v) => String(v).trim()));
    const limpios = limpiarAnalisis(filas.map((f) => f.a));
    if (limpios === null) return setError("Cada análisis necesita al menos el parámetro y el resultado.");
    const pdfs = new Map<number, File>();
    filas.forEach((f, j) => { if (f.pdf) pdfs.set(j, f.pdf); });
    if ([...pdfs.values()].some((f) => f.size > MAX_PDF_BYTES)) return setError("Cada PDF debe pesar máximo 3 MB.");
    if ([...pdfs.values()].reduce((n, f) => n + f.size, 0) > MAX_PDF_TOTAL) return setError("Los PDF juntos deben pesar máximo 4 MB.");
    if (limpios.length) datos.analisis = limpios;
    if (condiciones.length) datos.condiciones = condiciones;
    if (alergias.length) datos.alergias = alergias;
    if (intolerancias.length) datos.intolerancias = intolerancias;
    const conDatos = frecuencia.filter((f) => f.veces.trim() || f.cuales.trim());
    if (conDatos.length) datos.frecuencia_consumo = conDatos;
    setGuardando(true);
    setError("");
    const r = await guardarCliente(datos, pdfs);
    setGuardando(false);
    if (r.error || (!r.contrasena && !r.correo)) return setError(r.error ?? "No pudimos guardar al paciente. Inténtalo de nuevo.");
    if (r.correo) setCorreoAcceso(r.correo);
    else setContrasena(r.contrasena!);
  }

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link href="/MisPacientes" className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
            ← Volver
          </Link>
          <span className="text-xl font-semibold text-emerald-700">Amara</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-8">
        <h1 className="text-3xl font-semibold">Nuevo paciente</h1>
        <p className="mt-1 text-stone-500">Solo los datos generales son obligatorios. El resto puedes completarlo ahora o en una cita posterior.</p>

        <form key={version} onSubmit={enviar} className="mt-8 space-y-4">
          {SECCIONES.map((s, i) => (
            <details key={s.titulo} open={i === 0} className="group rounded-2xl border border-stone-200 bg-white shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-6 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                <span className="text-lg font-semibold">
                  {s.titulo}
                  {s.obligatoria && <span className="ml-2 rounded-full bg-orange-500/15 px-2 py-0.5 text-xs font-semibold">Obligatorio</span>}
                </span>
                <span aria-hidden className="text-stone-500 transition group-open:rotate-180">⌄</span>
              </summary>
              {s.analisis ? (
                <div className="space-y-4 border-t border-stone-200 p-6">
                  <p className="text-sm text-stone-500">Agrega cada estudio por separado (glucosa, colesterol, triglicéridos...). Es opcional.</p>
                  {analisis.map((a, i) => (
                    <div key={i} className="grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor={`an-par-${i}`} className="mb-1 block text-sm font-medium">Parámetro</label>
                        <input id={`an-par-${i}`} value={a.parametro} onChange={(e) => cambiarAnalisis(i, "parametro", e.target.value)} maxLength={100} placeholder="Glucosa en ayuno" className={inputClase} />
                      </div>
                      <div>
                        <label htmlFor={`an-fec-${i}`} className="mb-1 block text-sm font-medium">Fecha de la prueba</label>
                        <input id={`an-fec-${i}`} type="date" value={a.fecha} onChange={(e) => cambiarAnalisis(i, "fecha", e.target.value)} className={inputClase} />
                      </div>
                      <div>
                        <label htmlFor={`an-res-${i}`} className="mb-1 block text-sm font-medium">Resultado</label>
                        <input id={`an-res-${i}`} value={a.resultado} onChange={(e) => cambiarAnalisis(i, "resultado", e.target.value)} maxLength={100} placeholder="105 mg/dl" className={inputClase} />
                      </div>
                      <div>
                        <label htmlFor={`an-ref-${i}`} className="mb-1 block text-sm font-medium">Valor de referencia</label>
                        <input id={`an-ref-${i}`} value={a.referencia} onChange={(e) => cambiarAnalisis(i, "referencia", e.target.value)} maxLength={100} placeholder="70 - 100 mg/dl" className={inputClase} />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor={`an-int-${i}`} className="mb-1 block text-sm font-medium">Interpretación</label>
                        <textarea id={`an-int-${i}`} rows={2} value={a.interpretacion} onChange={(e) => cambiarAnalisis(i, "interpretacion", e.target.value)} maxLength={500} className={inputClase} />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor={`an-pdf-${i}`} className="mb-1 block text-sm font-medium">PDF del estudio (opcional)</label>
                        <input
                          id={`an-pdf-${i}`}
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            if (f && (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name))) { e.target.value = ""; return setError("Solo se permiten archivos PDF."); }
                            if (f && f.size > MAX_PDF_BYTES) { e.target.value = ""; return setError("Cada PDF debe pesar máximo 3 MB."); }
                            setError("");
                            setPdfsAnalisis((l) => { const n = [...l]; n[i] = f; return n; });
                          }}
                          className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-stone-200 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-semibold hover:file:border-emerald-700"
                        />
                        <p className="mt-1 text-xs text-stone-500">Solo PDF, máximo 3 MB por archivo.</p>
                      </div>
                      <div className="sm:col-span-2">
                        <button type="button" onClick={() => { setAnalisis((l) => l.filter((_, j) => j !== i)); setPdfsAnalisis((l) => l.filter((_, j) => j !== i)); }} className="text-sm font-medium text-stone-500 underline-offset-4 hover:text-stone-900 hover:underline">
                          Quitar este análisis
                        </button>
                      </div>
                    </div>
                  ))}
                  {analisis.length < MAX_ANALISIS && (
                    <button type="button" onClick={() => setAnalisis((l) => [...l, { ...ANALISIS_VACIO }])} className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                      + Agregar análisis
                    </button>
                  )}
                </div>
              ) : (
              <div data-limpiable={s.obligatoria ? "" : undefined} className="grid gap-4 border-t border-stone-200 p-6 sm:grid-cols-2">
                {s.campos.map(([etiqueta, tipo = "text", opciones]) => {
                  const id = slug(etiqueta);
                  return (
                    <div key={id} className={tipo === "area" || tipo === "frecuencia" ? "sm:col-span-2" : ""}>
                      <label id={`${id}-etiqueta`} htmlFor={tipo === "radio" ? undefined : id} className="mb-1 block text-sm font-medium">
                        {etiqueta}
                      </label>
                      {tipo === "frecuencia" ? (
                        <TablaFrecuencia filas={frecuencia} onCambio={(i, campo, valor) => setFrecuencia((l) => l.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)))} clase={inputClase} />
                      ) : tipo === "radio" ? (
                        <fieldset className="flex gap-6" aria-labelledby={`${id}-etiqueta`}>
                          {opciones?.map((o) => (
                            <label key={o} className="flex cursor-pointer items-center gap-2 text-base">
                              <input type="radio" name={id} value={o} className="h-4 w-4 accent-emerald-700" />
                              {o}
                            </label>
                          ))}
                        </fieldset>
                      ) : tipo === "select" ? (
                        <select id={id} name={id} required={s.obligatoria} defaultValue="" className={inputClase}>
                          <option value="" disabled>Selecciona una opción</option>
                          {opciones?.map((o) => (
                            <option key={o} value={o}>{o}</option>
                          ))}
                        </select>
                      ) : tipo === "area" ? (
                        <textarea id={id} name={id} rows={3} required={s.obligatoria} className={inputClase} />
                      ) : (
                        <input id={id} name={id} type={tipo === "cp" ? "text" : tipo} required={s.obligatoria} inputMode={tipo === "tel" || tipo === "cp" ? "numeric" : undefined} pattern={tipo === "tel" ? "[0-9]{10}" : tipo === "cp" ? "[0-9]{5}" : undefined} maxLength={tipo === "tel" ? 10 : tipo === "cp" ? 5 : undefined} title={tipo === "tel" ? "10 dígitos, solo números" : tipo === "cp" ? "5 dígitos, solo números" : undefined} onInput={tipo === "tel" || tipo === "cp" ? soloDigitos : undefined} min={tipo === "number" ? 0 : undefined} step={tipo === "number" ? "any" : undefined} className={inputClase} />
                      )}
                    </div>
                  );
                })}
                {s.obligatoria && (
                  <div className="sm:col-span-2">
                    <button type="button" onClick={limpiarCampos} className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                      Limpiar campos
                    </button>
                  </div>
                )}
              </div>
              )}
              {s.estructurado && (
                <div className="border-t border-stone-200 p-6">
                  <BloqueSalud
                    prefijo="alta"
                    condiciones={condiciones}
                    alergias={alergias}
                    intolerancias={intolerancias}
                    onCondiciones={setCondiciones}
                    onAlergias={setAlergias}
                    onIntolerancias={setIntolerancias}
                  />
                </div>
              )}
            </details>
          ))}

          <fieldset className="rounded-2xl border border-stone-200 bg-white p-4">
            <legend className="px-1 text-base font-semibold">Acceso del paciente a su cuenta</legend>
            <label className="flex cursor-pointer items-start gap-3 py-1.5">
              <input type="radio" name="acceso" value="temporal" defaultChecked className="mt-1 h-5 w-5 accent-emerald-700" />
              <span>Contraseña temporal<span className="block text-sm text-stone-500">Yo se la doy en la consulta (vence en 48 horas).</span></span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 py-1.5">
              <input type="radio" name="acceso" value="correo" className="mt-1 h-5 w-5 accent-emerald-700" />
              <span>Enviarle un correo para que cree su contraseña<span className="block text-sm text-stone-500">Recibe un enlace en el correo que registraste y elige su propia contraseña.</span></span>
            </label>
          </fieldset>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">
              {error}
            </p>
          )}
          <button type="submit" disabled={guardando} className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white shadow-sm hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-60">
            {guardando ? "Guardando..." : "Agregar paciente"}
          </button>
        </form>
      </main>

      {aviso && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-stone-900 px-5 py-3 text-sm font-medium text-white shadow-lg">
          {aviso}
        </div>
      )}

      {correoAcceso && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="titulo-correo" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 id="titulo-correo" className="text-xl font-semibold">Paciente agregado</h2>
            {correoAcceso.enviado ? (
              <p className="mt-2 text-stone-500">Enviamos un correo a <strong className="text-stone-900">{correoAcceso.direccion}</strong> con el enlace para que el paciente cree su contraseña. Dile que revise también la carpeta de spam; el enlace vence en poco tiempo.</p>
            ) : (
              <p role="alert" className="mt-3 rounded-xl bg-orange-50 px-4 py-3 text-sm">
                El paciente quedó guardado, pero {correoAcceso.limite ? "se enviaron demasiados correos y " : ""}no pudimos enviar el correo a {correoAcceso.direccion}. Podrás reenviarlo desde tu lista de pacientes, o darle una contraseña temporal.
              </p>
            )}
            <button onClick={terminar} className="mt-5 w-full rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2">
              Continuar
            </button>
          </div>
        </div>
      )}

      {contrasena && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="titulo-clave" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 id="titulo-clave" className="text-xl font-semibold">Paciente agregado</h2>
            <p className="mt-2 text-stone-500">Esta es la contraseña temporal del paciente. Dísela para su primer ingreso; después deberá crear una propia.</p>
            <p className="mt-4 select-all rounded-xl bg-emerald-50 px-4 py-4 text-center font-mono text-2xl tracking-widest">{contrasena}</p>
            <p className="mt-3 rounded-xl bg-orange-50 px-4 py-3 text-sm">Podrás consultarla de nuevo desde tu lista de pacientes mientras el paciente sea nuevo y no haya creado la suya. Vence en 48 horas.</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button onClick={copiar} className="rounded-xl border border-stone-200 px-4 py-3 text-base font-semibold hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                Copiar
              </button>
              <button onClick={terminar} className="flex-1 rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2">
                Ya la anoté, continuar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}