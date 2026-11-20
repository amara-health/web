import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { enviarCorreoAcceso, origenDe } from "@/lib/correoAcceso";
import { descifrarValor } from "@/lib/pacientesCifrado";

// Reenvía al paciente el correo para crear su contraseña. Solo su nutriólogo, y solo mientras el paciente aún no la haya creado.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { data: cliente } = await supabase.from("clientes").select("id, user_id, correo, estatus").eq("id", id).eq("nutriologo_id", user.id).maybeSingle();
  if (!cliente?.user_id) return NextResponse.json({ error: "Paciente no encontrado" }, { status: 404 });
  const { data: perfil } = await createAdminClient().from("perfiles").select("debe_cambiar_contrasena").eq("id", cliente.user_id).maybeSingle();
  if (!perfil?.debe_cambiar_contrasena) return NextResponse.json({ error: "El paciente ya creó su propia contraseña." }, { status: 409 });
  const correo = String(descifrarValor(cliente.correo, id, "correo")); // el correo se guarda cifrado
  const envio = await enviarCorreoAcceso(correo, origenDe(req));
  if (!envio.ok) return NextResponse.json({ error: envio.limite ? "Se enviaron demasiados correos. Espera unos minutos e inténtalo de nuevo." : "No se pudo enviar el correo. Inténtalo de nuevo." }, { status: envio.limite ? 429 : 502 });
  return NextResponse.json({ ok: true, correo });
}
