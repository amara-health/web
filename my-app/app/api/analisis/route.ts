import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { analisisDe } from "@/lib/historia";
import { descifrarValor } from "@/lib/pacientesCifrado";

// Abre el PDF de un análisis. Solo lo consigue el nutriólogo del paciente o el propio paciente (RLS sobre clientes_v);
// después el servidor firma un enlace que vence en 2 minutos. El bucket es privado.
// Uso: GET /api/analisis?clienteId=<id>&i=<posición del análisis>
export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const url = new URL(req.url);
  const clienteId = url.searchParams.get("clienteId") ?? "";
  const i = Number(url.searchParams.get("i"));
  if (!/^[0-9a-f-]{36}$/i.test(clienteId) || !Number.isInteger(i) || i < 0) return NextResponse.json({ error: "Solicitud no válida" }, { status: 400 });

  const { data: c } = await supabase.from("clientes").select("id, historia").eq("id", clienteId).maybeSingle();
  if (!c) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const archivo = analisisDe(descifrarValor(c.historia, c.id as string, "historia") as Record<string, unknown> | null)[i]?.archivo; // la historia se guarda cifrada
  if (!archivo || !archivo.startsWith(`${clienteId}/`)) return NextResponse.json({ error: "Este análisis no tiene PDF." }, { status: 404 });

  const { data, error } = await createAdminClient().storage.from("analisis").createSignedUrl(archivo, 120);
  if (error || !data?.signedUrl) return NextResponse.json({ error: "No se pudo abrir el PDF." }, { status: 500 });
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
}
