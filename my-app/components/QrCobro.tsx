"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";

// Muestra el link de cobro del nutriólogo como código QR para que el paciente lo escanee con su celular.
// El QR se genera en el navegador: el link no se envía a ningún servicio externo.
export default function QrCobro({ link, monto }: { link: string | null | undefined; monto?: number | null }) {
  const [visible, setVisible] = useState(false);

  if (!link) {
    return <p className="text-sm text-stone-500">Para cobrar con QR, agrega tu link de cobro en tu perfil (menú → Perfil).</p>;
  }
  return (
    <div className="rounded-xl border border-stone-200 p-4">
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-expanded={visible}
        className="w-full rounded-xl border border-emerald-700 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
      >
        {visible ? "Ocultar QR de cobro" : "Mostrar QR de cobro"}
      </button>
      {visible && (
        <div className="mt-4 flex flex-col items-center gap-2">
          <div className="rounded-xl bg-white p-3 ring-1 ring-stone-200">
            <QRCodeSVG value={link} size={208} level="M" role="img" aria-label="Código QR para pagar la cita" />
          </div>
          <p className="text-center text-sm text-stone-500">
            Pide al paciente que escanee el código con la cámara de su celular{monto ? ` y pague ${monto.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}` : ""}.
          </p>
          <p className="text-center text-xs text-stone-500">Cuando recibas el pago, regístralo para concluir la cita. Los pagos no son reembolsables.</p>
        </div>
      )}
    </div>
  );
}
