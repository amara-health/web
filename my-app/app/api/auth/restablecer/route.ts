import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Tras restablecer la contraseña por correo: si la cuenta era de un paciente con contraseña temporal, esa ya no aplica.
// Solo toca las banderas de quien hace la llamada; no recibe ni cambia contraseñas.
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const admin = createAdminClient();
  await admin.from("perfiles").update({ debe_cambiar_contrasena: false, contrasena_temporal_vence: null }).eq("id", user.id);
  await admin.from("claves_temporales").delete().eq("user_id", user.id);
  return NextResponse.json({ ok: true });
}
