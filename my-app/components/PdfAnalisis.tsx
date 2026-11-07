// Enlace para abrir el PDF de un análisis (si lo tiene). El servidor comprueba que quien lo pide sea el nutriólogo del paciente o el propio paciente.
export function PdfAnalisis({ clienteId, indice, nombre }: { clienteId?: string; indice: number; nombre?: string }) {
  if (!clienteId) return null;
  return (
    <a
      href={`/api/analisis?clienteId=${encodeURIComponent(clienteId)}&i=${indice}`}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-white px-3 py-1.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
    >
      Ver PDF{nombre ? ` · ${nombre}` : ""}
    </a>
  );
}
