import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generarContrasena, HORAS_DE_VIGENCIA } from "@/lib/contrasena";
import { cifrar, descifrar } from "@/lib/cifrado";

// Nunca se cachea: estas respuestas pueden incluir una contraseña.
const responder = (cuerpo: unknown, status = 200) => NextResponse.json(cuerpo, { status, headers: { "Cache-Control": "no-store" } });

// Comprueba que quien llama es el nutriólogo dueño del cliente y que el cliente sigue como nuevo.
async function clienteNuevoDelNutriologo(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: responder({ error: "No autorizado" }, 401) };

  const { data: cliente } = await supabase
    .from("clientes")
    .select("id, user_id, estatus")
    .eq("id", id)
    .eq("nutriologo_id", user.id)
    .maybeSingle();
  if (!cliente || !cliente.user_id) return { error: responder({ error: "Cliente no encontrado" }, 404) };
  if (cliente.estatus !== "nuevo") {
    return { error: responder({ error: "La contraseña temporal solo está disponible mientras el cliente es nuevo." }, 409) };
  }
  return { cliente: cliente as { id: string; user_id: string; estatus: string } };
}

// Consulta el estado del acceso del cliente y, si la temporal sigue vigente, la devuelve descifrada.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await clienteNuevoDelNutriologo(id);
  if ("error" in ctx) return ctx.error;
  const { cliente } = ctx;

  const admin = createAdminClient();
  const { data: perfil } = await admin
    .from("perfiles")
    .select("debe_cambiar_contrasena, contrasena_temporal_vence")
    .eq("id", cliente.user_id)
    .maybeSingle();

  if (!perfil?.debe_cambiar_contrasena) return responder({ error: "El cliente ya creó su propia contraseña.", codigo: "propia" }, 409);

  const vence = (perfil.contrasena_temporal_vence as string | null) ?? null;
  if (vence && new Date(vence) < new Date()) return responder({ error: "La contraseña temporal venció. Genera una nueva.", codigo: "vencida" }, 410);

  const { data: fila } = await admin.from("claves_temporales").select("cifrada").eq("cliente_id", cliente.id).maybeSingle();
  if (!fila) return responder({ error: "No hay una contraseña guardada. Genera una nueva.", codigo: "sin_clave" }, 404);

  try {
    return responder({ contrasenaTemporal: descifrar(fila.cifrada), vence });
  } catch {
    // Llave distinta o dato dañado: se puede generar una nueva.
    return responder({ error: "No se pudo recuperar la contraseña. Genera una nueva.", codigo: "sin_clave" }, 404);
  }
}

// Genera una contraseña temporal nueva; la anterior deja de funcionar.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await clienteNuevoDelNutriologo(id);
  if ("error" in ctx) return ctx.error;
  const { cliente } = ctx;

  const admin = createAdminClient();
  const { data: perfil } = await admin.from("perfiles").select("debe_cambiar_contrasena").eq("id", cliente.user_id).maybeSingle();
  if (!perfil?.debe_cambiar_contrasena) {
    // El cliente ya eligió su propia contraseña: no se le sobrescribe.
    return responder({ error: "El cliente ya creó su propia contraseña." }, 409);
  }

  const contrasena = generarContrasena();
  const vence = new Date(Date.now() + HORAS_DE_VIGENCIA * 3600 * 1000).toISOString();

  const { error: errPass } = await admin.auth.admin.updateUserById(cliente.user_id, { password: contrasena });
  if (errPass) return responder({ error: "No se pudo generar la contraseña" }, 500);

  const { error: errPerfil } = await admin
    .from("perfiles")
    .update({ debe_cambiar_contrasena: true, contrasena_temporal_vence: vence })
    .eq("id", cliente.user_id);
  if (errPerfil) return responder({ error: "No se pudo completar el cambio" }, 500);

  try {
    const { error } = await admin
      .from("claves_temporales")
      .upsert({ cliente_id: cliente.id, user_id: cliente.user_id, cifrada: cifrar(contrasena), creada_en: new Date().toISOString() });
    if (error) throw error;
  } catch {
    console.error("No se pudo guardar la contraseña temporal cifrada"); // se muestra ahora igualmente
  }

  return responder({ contrasenaTemporal: contrasena, vence });
}

// Elimina al cliente (solo su nutriólogo puede hacerlo) y también su cuenta de acceso.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  // 1. Quién llama y si el cliente es suyo
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return responder({ error: "No autorizado" }, 401);

  const { data: cliente } = await supabase
    .from("clientes")
    .select("id, user_id")
    .eq("id", id)
    .eq("nutriologo_id", user.id)
    .maybeSingle();
  if (!cliente) return responder({ error: "Cliente no encontrado" }, 404);

  const admin = createAdminClient();

  // 2. Contraseña temporal guardada (si existe)
  await admin.from("claves_temporales").delete().eq("cliente_id", cliente.id);

  // 3. La fila del cliente
  const { error: errCliente } = await admin.from("clientes").delete().eq("id", cliente.id);
  if (errCliente) {
    console.error("Error al eliminar cliente:", errCliente);
    if (errCliente.code === "23503") {
      return responder({ error: "No se pudo eliminar: el cliente tiene citas, dietas o pagos relacionados." }, 409);
    }
    return responder({ error: "No se pudo eliminar el cliente" }, 500);
  }

  // 4. Su perfil y su cuenta de acceso
  if (cliente.user_id) {
    await admin.from("perfiles").delete().eq("id", cliente.user_id);
    const { error: errCuenta } = await admin.auth.admin.deleteUser(cliente.user_id);
    if (errCuenta) console.error("Cliente eliminado, pero no su cuenta de acceso:", errCuenta);
  }

  return responder({ ok: true, mensaje: "Cliente eliminado correctamente." });
}