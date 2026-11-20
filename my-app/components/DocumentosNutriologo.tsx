"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Doc = { id: string; nombre: string; tamano: number; created_at: string };
const MAX = 5;
const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// Documentos profesionales (cédula, título...). Solo el supernutriólogo los sube y quita (pasa nutriologoId y soloLectura=false);
// el propio nutriólogo únicamente los ve (soloLectura).
export default function DocumentosNutriologo({ nutriologoId, soloLectura = false }: { nutriologoId?: string; soloLectura?: boolean }) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [quitar, setQuitar] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const q = nutriologoId ? `?nutriologoId=${nutriologoId}` : "";

  const cargar = useCallback(async () => {
    try {
      const r = await fetch(`/api/documentos-nutriologo${q}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error();
      setDocs(d.documentos ?? []);
      setError("");
    } catch {
      setError("No se pudieron cargar los documentos.");
    }
    setCargando(false);
  }, [q]);
  useEffect(() => { void cargar(); }, [cargar]);

  async function subir(archivo: File | undefined) {
    if (!archivo) return;
    if (archivo.type !== "application/pdf" && !/\.pdf$/i.test(archivo.name)) return setError("Solo se permiten archivos PDF.");
    if (archivo.size > 5 * 1024 * 1024) return setError("Cada PDF debe pesar máximo 5 MB.");
    setSubiendo(true);
    setError("");
    const f = new FormData();
    f.append("archivo", archivo);
    f.append("nutriologoId", nutriologoId ?? "");
    try {
      const r = await fetch("/api/documentos-nutriologo", { method: "POST", body: f });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setError(String(d.error ?? "No se pudo subir el archivo."));
    } catch {
      setError("No hay conexión. Inténtalo de nuevo.");
    }
    setSubiendo(false);
    if (entrada.current) entrada.current.value = "";
    void cargar();
  }

  async function eliminar(id: string) {
    setQuitar(null);
    setError("");
    const r = await fetch(`/api/documentos-nutriologo?id=${id}&nutriologoId=${nutriologoId ?? ""}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) setError("No se pudo eliminar el documento.");
    void cargar();
  }

  const lleno = docs.length >= MAX;
  return (
    <section aria-labelledby="titulo-docs">
      <h3 id="titulo-docs" className="font-semibold">Documentos ({docs.length} de {MAX})</h3>
      <p className="mt-1 text-sm text-stone-500">{soloLectura ? "Cédula profesional u otros documentos de tu perfil. Los carga el administrador." : `Cédula profesional u otros documentos del nutriólogo. Solo PDF, hasta ${MAX} archivos de máximo 5 MB cada uno.`}</p>
      {cargando ? (
        <p className="mt-3 text-sm text-stone-500">Cargando...</p>
      ) : docs.length === 0 ? (
        <p className="mt-3 rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-500">{nutriologoId ? "Este nutriólogo aún no tiene documentos." : "Aún no tienes documentos cargados. Pídele al administrador que los suba."}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm">
              <span className="min-w-0 flex-1 truncate font-medium">{d.nombre} <span className="font-normal text-stone-500">· {kb(d.tamano)}</span></span>
              <span className="flex items-center gap-3">
                <a href={`/api/documentos-nutriologo?abrir=${d.id}${q ? `&nutriologoId=${nutriologoId}` : ""}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-700 hover:underline">Ver</a>
                {!soloLectura && (quitar === d.id ? (
                  <span className="flex items-center gap-2">
                    <button type="button" onClick={() => eliminar(d.id)} className="font-semibold text-red-500 hover:underline">Sí, quitar</button>
                    <button type="button" onClick={() => setQuitar(null)} className="text-stone-500 hover:underline">Cancelar</button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setQuitar(d.id)} aria-label={`Quitar ${d.nombre}`} className="font-semibold text-red-500 hover:underline">Quitar</button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!soloLectura && (
        <div className="mt-3">
          <input ref={entrada} id="subir-doc" type="file" accept="application/pdf,.pdf" className="sr-only" disabled={subiendo || lleno} onChange={(e) => void subir(e.target.files?.[0])} />
          <label htmlFor="subir-doc" className={`inline-block rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold transition focus-within:ring-2 ${subiendo || lleno ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-emerald-700 hover:text-emerald-700"}`}>
            {subiendo ? "Subiendo..." : lleno ? `Límite de ${MAX} documentos` : "+ Subir PDF"}
          </label>
        </div>
      )}
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
    </section>
  );
}
