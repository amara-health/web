import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Primer ingreso del cliente: define su contraseña propia y baja el indicador de cambio obligatorio.
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { contrasena } = await req.json().catch(() => ({ contrasena: "" }));
  const valida =
    typeof contrasena === "string" &&
    contrasena.length >= 10 &&
    /[a-z]/.test(contrasena) &&
    /[A-Z]/.test(contrasena) &&
    /[0-9]/.test(contrasena);
  if (!valida) {
    return NextResponse.json(
      { error: "La contraseña debe tener al menos 10 caracteres, con mayúscula, minúscula y número." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  // Una contraseña temporal vencida ya no permite continuar: hay que pedir una nueva al nutriólogo.
  const { data: actual } = await admin.from("perfiles").select("contrasena_temporal_vence").eq("id", user.id).maybeSingle();
  if (actual?.contrasena_temporal_vence && new Date(actual.contrasena_temporal_vence) < new Date()) {
    return NextResponse.json({ error: "La contraseña temporal venció. Pide una nueva a tu nutriólogo." }, { status: 403 });
  }

  const { error: errPass } = await admin.auth.admin.updateUserById(user.id, { password: contrasena });
  if (errPass) return NextResponse.json({ error: "No se pudo actualizar la contraseña" }, { status: 500 });

  // Solo el servidor puede tocar estos campos: el cliente no tiene permiso de escritura sobre su perfil.
  const { error: errPerfil } = await admin
    .from("perfiles")
    .update({ debe_cambiar_contrasena: false, contrasena_temporal_vence: null })
    .eq("id", user.id);
  if (errPerfil) return NextResponse.json({ error: "No se pudo completar el cambio" }, { status: 500 });

  // Ya no hay contraseña temporal: se borra la copia cifrada.
  await admin.from("claves_temporales").delete().eq("user_id", user.id);

  return NextResponse.json({ ok: true });
}
