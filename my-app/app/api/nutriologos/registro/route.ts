import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

// Alta de nutriólogos: solo se permite con el código de invitación (CODIGO_NUTRIOLOGOS, variable de servidor).
// Para que nadie se salte este código, desactiva "Allow new users to sign up" en Supabase (Authentication).
function codigoCorrecto(recibido: string): boolean {
  const esperado = process.env.CODIGO_NUTRIOLOGOS ?? "";
  if (!esperado) return false; // sin código configurado, nadie se puede registrar
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const d = await req.json().catch(() => null);
  if (!d || typeof d !== "object") return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });

  if (!codigoCorrecto(String(d.codigo ?? "").trim())) {
    return NextResponse.json({ error: "El código de registro no es correcto." }, { status: 403 });
  }

  const nombre = String(d.nombre ?? "").trim();
  const apellido = String(d.apellido ?? "").trim();
  const celular = String(d.celular ?? "").replace(/\D/g, "");
  const correo = String(d.correo ?? "").trim().toLowerCase();
  const contrasena = String(d.contrasena ?? "");

  if (!nombre || !apellido) return NextResponse.json({ error: "Nombre y apellido son obligatorios." }, { status: 400 });
  if (celular.length !== 10) return NextResponse.json({ error: "El celular debe tener 10 dígitos." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return NextResponse.json({ error: "El correo electrónico no es válido." }, { status: 400 });
  if (contrasena.length < 10) return NextResponse.json({ error: "La contraseña debe tener al menos 10 caracteres." }, { status: 400 });

  const admin = createAdminClient();
  // El trigger crear_perfil toma estos datos y crea el perfil con rol nutriólogo.
  const { error } = await admin.auth.admin.createUser({
    email: correo,
    password: contrasena,
    email_confirm: true,
    user_metadata: { rol: "nutriologo", nombre, apellido, celular },
  });
  if (error) {
    const yaExiste = /registered|already|exists/i.test(error.message);
    return NextResponse.json(
      { error: yaExiste ? "Ese correo ya está registrado." : "No pudimos completar el registro. Inténtalo de nuevo." },
      { status: yaExiste ? 409 : 500 }
    );
  }
  return NextResponse.json({ ok: true });
}
