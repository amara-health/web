import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generarContrasena, HORAS_DE_VIGENCIA } from "@/lib/contrasena";
import { cifrar } from "@/lib/cifrado";
import { cifrarCampos, cifrarValor, huellaCorreo } from "@/lib/pacientesCifrado";
import { randomUUID } from "node:crypto";
import { enviarCorreoAcceso, origenDe } from "@/lib/correoAcceso";
import { CONDICIONES, MAX_PDF_BYTES, MAX_PDF_TOTAL, limpiarAnalisis, limpiarFrecuencia, limpiarLista, type Analisis } from "@/lib/historia";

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

  // Llega como JSON o, si hay PDF de algún análisis, como multipart: "datos" (JSON) + "pdf_0", "pdf_1"... (uno por análisis, en el mismo orden).
  let datos: Record<string, unknown> | null = null;
  const pdfs = new Map<number, File>();
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const fd = await req.formData().catch(() => null);
    try { datos = fd ? JSON.parse(String(fd.get("datos") ?? "")) : null; } catch { datos = null; }
    if (fd) for (const [k, v] of fd.entries()) { const m = /^pdf_(\d+)$/.exec(k); if (m && typeof v !== "string") pdfs.set(Number(m[1]), v); }
  } else {
    datos = await req.json().catch(() => null);
  }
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

  const fechaNac = String(datos.fecha_de_nacimiento).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaNac) || Number.isNaN(new Date(`${fechaNac}T00:00:00Z`).getTime()) || fechaNac > new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: "La fecha de nacimiento no es válida." }, { status: 400 });
  }

  // Los datos personales del paciente se guardan cifrados. Se comprueba antes de crear nada que la clave esté configurada.
  try { huellaCorreo(correo); } catch {
    console.error("Alta de paciente: falta o es inválida la variable DATOS_CLAVE");
    return NextResponse.json({ error: "El cifrado de datos no está configurado. Avisa al administrador." }, { status: 500 });
  }

  const codigoPostal = String(datos.codigo_postal).trim();
  if (!/^\d{5}$/.test(codigoPostal)) {
    return NextResponse.json({ error: "El código postal debe tener 5 dígitos." }, { status: 400 });
  }

  // PDF de los análisis: se validan antes de crear nada (tipo, tamaño y que de verdad sea un PDF).
  const analisisPrevio = limpiarAnalisis(datos.analisis);
  let totalPdf = 0;
  const bytesPdf = new Map<number, Uint8Array>();
  for (const [i, f] of pdfs) {
    if (!analisisPrevio || i >= analisisPrevio.length) return NextResponse.json({ error: "Un PDF no corresponde a ningún análisis." }, { status: 400 });
    if (f.size > MAX_PDF_BYTES) return NextResponse.json({ error: "Cada PDF debe pesar máximo 3 MB." }, { status: 400 });
    const b = new Uint8Array(await f.arrayBuffer());
    if (String.fromCharCode(...b.slice(0, 5)) !== "%PDF-") return NextResponse.json({ error: "Solo se permiten archivos PDF." }, { status: 400 });
    totalPdf += b.length;
    bytesPdf.set(i, b);
  }
  if (totalPdf > MAX_PDF_TOTAL) return NextResponse.json({ error: "Los PDF juntos deben pesar máximo 4 MB." }, { status: 400 });

  // Acceso del paciente: "temporal" (se la da el nutriólogo en la consulta) o "correo" (el paciente crea la suya con un enlace por correo).
  const porCorreo = datos.acceso === "correo";
  // Con correo, la cuenta nace con una contraseña aleatoria que nadie conoce; el paciente la reemplaza al abrir su enlace.
  const contrasena = generarContrasena(porCorreo ? 32 : 12);
  const admin = createAdminClient();

  const { data: creado, error: errCuenta } = await admin.auth.admin.createUser({
    email: correo,
    password: contrasena,
    email_confirm: true,
    user_metadata: { rol: "cliente" }, // el nombre del paciente NO va aquí: se guarda cifrado en su ficha
  });
  if (errCuenta || !creado?.user) {
    console.error("Alta de paciente: no se pudo crear la cuenta:", errCuenta?.message);
    const yaExiste = /already|registered|exists/i.test(errCuenta?.message ?? "");
    return NextResponse.json(
      { error: yaExiste ? "Ese correo ya está registrado." : "No se pudo crear la cuenta del paciente." },
      { status: yaExiste ? 409 : 500 }
    );
  }

  const vence = porCorreo ? null : new Date(Date.now() + HORAS_DE_VIGENCIA * 3600 * 1000).toISOString();
  const { error: errPerfil } = await admin
    .from("perfiles")
    .update({ debe_cambiar_contrasena: true, contrasena_temporal_vence: vence })
    .eq("id", creado.user.id);

  // Las rutas de archivo nunca se aceptan del navegador: las asigna este servidor al subir los PDF.
  const analisis: Analisis[] | null = analisisPrevio?.map((a) => ({ parametro: a.parametro, fecha: a.fecha, resultado: a.resultado, referencia: a.referencia, interpretacion: a.interpretacion })) ?? null;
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

  // La ficha se guarda con los datos personales cifrados (cada valor ligado a este paciente y a su columna).
  const clienteId = randomUUID();
  const { data: cliente, error: errCliente } = await supabase
    .from("clientes")
    .insert({
      id: clienteId,
      nutriologo_id: user.id,
      user_id: creado.user.id,
      genero: String(datos.genero).trim(),
      estado_civil: String(datos.estado_civil).trim(),
      correo_hash: huellaCorreo(correo),
      ...cifrarCampos(clienteId, {
        nombre: String(datos.nombre_del_paciente).trim(),
        apellido: String(datos.apellido_del_paciente).trim(),
        fecha_nacimiento: fechaNac,
        colonia: String(datos.colonia).trim(),
        municipio: String(datos.municipio).trim(),
        codigo_postal: codigoPostal,
        telefono,
        correo,
        motivo_consulta: String(datos.motivo_de_consulta).trim(),
        historia,
      }),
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

  // PDF de los análisis: se suben al almacenamiento privado y su ruta se guarda en el análisis correspondiente.
  if (bytesPdf.size) {
    const subidos: string[] = [];
    let falla = false;
    for (const [i, b] of bytesPdf) {
      const ruta = `${cliente.id}/${randomUUID()}.pdf`;
      const { error: errSubida } = await admin.storage.from("analisis").upload(ruta, b, { contentType: "application/pdf", upsert: false });
      if (errSubida) { console.error("Alta de paciente: no se pudo subir un PDF:", errSubida.message); falla = true; break; }
      subidos.push(ruta);
      analisis[i] = { ...analisis[i], archivo: ruta, archivo_nombre: (pdfs.get(i)?.name ?? "analisis.pdf").replace(/[^\w .()-]/g, "_").slice(0, 120) || "analisis.pdf" };
    }
    if (!falla) {
      const { error: errHist } = await admin.from("clientes").update({ historia: cifrarValor({ ...historia, analisis }, cliente.id, "historia") }).eq("id", cliente.id);
      if (errHist) { console.error("Alta de paciente: no se pudo guardar la ruta de los PDF:", errHist.message); falla = true; }
    }
    if (falla) {
      if (subidos.length) await admin.storage.from("analisis").remove(subidos);
      await supabase.from("clientes").delete().eq("id", cliente.id);
      await admin.auth.admin.deleteUser(creado.user.id);
      return NextResponse.json({ error: "No se pudo guardar el PDF de un análisis. Inténtalo de nuevo." }, { status: 500 });
    }
  }

  // Acceso por correo: se manda el enlace para que el paciente cree su contraseña. Si no sale, el paciente queda guardado y se puede reenviar.
  if (porCorreo) {
    const envio = await enviarCorreoAcceso(correo, origenDe(req));
    return NextResponse.json(
      { id: cliente.id, acceso: "correo", correoEnviado: envio.ok, correo, limite: envio.limite === true },
      { status: 201, headers: { "Cache-Control": "no-store" } }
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
