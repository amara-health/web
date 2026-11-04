import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generarContrasena, HORAS_DE_VIGENCIA } from "@/lib/contrasena";
import { cifrar } from "@/lib/cifrado";
import { CONDICIONES, limpiarAnalisis, limpiarFrecuencia, limpiarLista } from "@/lib/historia";

const OBLIGATORIOS = [
  "nombre_del_paciente", "apellido_del_paciente", "fecha_de_nacimiento", "genero", "colonia", "municipio",
  "codigo_postal", "telefono", "correo_electronico", "estado_civil", "motivo_de_consulta",
];

// Registra un paciente nuevo y crea su cuenta con una contraseña temporal que se devuelve UNA sola vez.
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { data: perfil } = await supabase.from("perfiles").select("rol").eq("id", user.id).maybeSingle();
  if (perfil?.rol !== "nutriologo") return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const datos = await req.json().catch(() => null);
  if (!datos || typeof datos !== "object") return NextResponse.json({ error: "Datos no válidos" }, { status: 400 });

  const faltan = OBLIGATORIOS.filter((k) => !String(datos[k] ?? "").trim());
  if (faltan.length) return NextResponse.json({ error: "Faltan datos obligatorios." }, { status: 400 });

  const correo = String(datos.correo_electronico).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    return NextResponse.json({ error: "El correo electrónico no es válido." }, { status: 400 });
  }

  const telefono = String(datos.telefono).replace(/\D/g, "");
  if (telefono.length !== 10) {
    return NextResponse.json({ error: "El teléfono debe tener 10 dígitos." }, { status: 400 });
  }

  const codigoPostal = String(datos.codigo_postal).trim();
  if (!/^\d{5}$/.test(codigoPostal)) {
    return NextResponse.json({ error: "El código postal debe tener 5 dígitos." }, { status: 400 });
  }

  const contrasena = generarContrasena();
  const admin = createAdminClient();

  const { data: creado, error: errCuenta } = await admin.auth.admin.createUser({
    email: correo,
    password: contrasena,
    email_confirm: true,
    user_metadata: { rol: "cliente", nombre: String(datos.nombre_del_paciente).trim() },
  });
  if (errCuenta || !creado?.user) {
    console.error("Alta de paciente: no se pudo crear la cuenta:", errCuenta?.message);
    const yaExiste = /already|registered|exists/i.test(errCuenta?.message ?? "");
    return NextResponse.json(
      { error: yaExiste ? "Ese correo ya está registrado." : "No se pudo crear la cuenta del paciente." },
      { status: yaExiste ? 409 : 500 }
    );
  }

  const vence = new Date(Date.now() + HORAS_DE_VIGENCIA * 3600 * 1000).toISOString();
  const { error: errPerfil } = await admin
    .from("perfiles")
    .update({ debe_cambiar_contrasena: true, contrasena_temporal_vence: vence })
    .eq("id", creado.user.id);

  const analisis = limpiarAnalisis(datos.analisis);
  if (analisis === null) {
    return NextResponse.json({ error: "Cada análisis necesita al menos el parámetro y el resultado." }, { status: 400 });
  }

  const frecuencia = limpiarFrecuencia(datos.frecuencia_consumo);
  if (frecuencia === null) {
    return NextResponse.json({ error: "La frecuencia de consumo por grupos de alimentos no es válida." }, { status: 400 });
  }

  const condiciones = limpiarLista(datos.condiciones);
  const alergias = limpiarLista(datos.alergias);
  const intolerancias = limpiarLista(datos.intolerancias);
  if (condiciones === null || alergias === null || intolerancias === null) {
    return NextResponse.json({ error: "Las condiciones, alergias e intolerancias no son válidas." }, { status: 400 });
  }

  // Todo lo que no es obligatorio se guarda tal cual en "historia".
  const historia: Record<string, unknown> = Object.fromEntries(
    Object.entries(datos).filter(([k, v]) => !OBLIGATORIOS.includes(k) && typeof v === "string" && v.trim() !== "")
  );
  if (analisis.length) historia.analisis = analisis;
  if (frecuencia.length) historia.frecuencia_consumo = frecuencia;
  const condicionesValidas = condiciones.filter((c) => CONDICIONES.includes(c));
  if (condicionesValidas.length) historia.condiciones = condicionesValidas;
  if (alergias.length) historia.alergias = alergias;
  if (intolerancias.length) historia.intolerancias = intolerancias;

  const { data: cliente, error: errCliente } = await supabase
    .from("clientes")
    .insert({
      nutriologo_id: user.id,
      user_id: creado.user.id,
      nombre: String(datos.nombre_del_paciente).trim(),
      apellido: String(datos.apellido_del_paciente).trim(),
      fecha_nacimiento: datos.fecha_de_nacimiento,
      genero: String(datos.genero).trim(),
      colonia: String(datos.colonia).trim(),
      municipio: String(datos.municipio).trim(),
      codigo_postal: codigoPostal,
      telefono,
      correo,
      estado_civil: String(datos.estado_civil).trim(),
      motivo_consulta: String(datos.motivo_de_consulta).trim(),
      historia,
    })
    .select("id")
    .single();

  if (errPerfil || errCliente || !cliente) {
    console.error("Alta de paciente: no se pudo guardar.", "perfil:", errPerfil?.message, "| cliente:", errCliente?.code, errCliente?.message);
    if (cliente?.id) await supabase.from("clientes").delete().eq("id", cliente.id); // no deja fichas huérfanas
    await admin.auth.admin.deleteUser(creado.user.id); // ni cuentas huérfanas
    const duplicado = errCliente?.code === "23505";
    return NextResponse.json(
      { error: duplicado ? "Ese correo ya está registrado." : "No se pudo guardar al paciente." },
      { status: duplicado ? 409 : 500 }
    );
  }

  // Se guarda cifrada para que el nutriólogo pueda consultarla después. Si falla, igual se entrega ahora.
  try {
    const { error: errClave } = await admin
      .from("claves_temporales")
      .upsert({ cliente_id: cliente.id, user_id: creado.user.id, cifrada: cifrar(contrasena) });
    if (errClave) console.error("No se pudo guardar la contraseña temporal cifrada");
  } catch (e) {
    console.error("No se pudo cifrar la contraseña temporal:", e instanceof Error ? e.message : "");
  }

  return NextResponse.json(
    { id: cliente.id, contrasenaTemporal: contrasena, vence },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
