import { createBrowserClient } from "@supabase/ssr";

// Cliente de Supabase para componentes con "use client" (usa la llave pública anon).
export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}