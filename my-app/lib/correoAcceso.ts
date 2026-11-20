import { createClient } from "@supabase/supabase-js";
import { urlSitio } from "@/lib/sitio";

// Solo para código de servidor. Manda a un paciente el correo (de Supabase) con el enlace para crear su contraseña.
// Usa flujo "implicit" para que el enlace funcione en el navegador del paciente aunque el correo se haya pedido desde el servidor.
// La dirección de regreso (origen + /restablecer-contrasena) debe estar en Authentication → URL Configuration → Redirect URLs.
export async function enviarCorreoAcceso(correo: string, origen: string): Promise<{ ok: boolean; limite?: boolean }> {
  const publico = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" },
  });
  const { error } = await publico.auth.resetPasswordForEmail(correo, { redirectTo: `${urlSitio(origen)}/restablecer-contrasena` });
  if (!error) return { ok: true };
  console.error("No se pudo enviar el correo de acceso:", error.status, error.message);
  return { ok: false, limite: error.status === 429 || /rate|limit/i.test(error.message) };
}

// Origen del sitio para armar el enlace: el de la petición del navegador.
export function origenDe(req: Request): string {
  const o = req.headers.get("origin");
  try { return o ? new URL(o).origin : new URL(req.url).origin; } catch { return new URL(req.url).origin; }
}
