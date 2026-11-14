// Enlace de WhatsApp (wa.me) con el recordatorio de cita ya escrito. El nutriólogo solo toca "Enviar".
// Teléfonos de México: 10 dígitos → se antepone 52.
export function enlaceRecordatorio(telefono: string | null | undefined, paciente: string, fechaHora: string | Date, nutriologo?: string | null): string | null {
  const digitos = String(telefono ?? "").replace(/\D/g, "");
  if (digitos.length < 10) return null;
  const numero = digitos.length === 10 ? `52${digitos}` : digitos;
  const f = new Date(fechaHora);
  const dia = f.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
  const hora = f.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false });
  const primerNombre = paciente.trim().split(/\s+/)[0] || "";
  const firma = nutriologo ? ` con ${nutriologo}` : "";
  const texto = `Hola ${primerNombre}, te recordamos tu cita en Amara${firma} el ${dia} a las ${hora}. ¡Te esperamos! Si no puedes asistir, avísanos por favor.`;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}
