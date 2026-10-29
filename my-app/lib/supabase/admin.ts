import { createClient } from "@supabase/supabase-js";

// Cliente con la llave de servicio: se salta RLS. Importar SOLO desde rutas de API o código de servidor,
// nunca desde un componente con "use client". La llave va en .env.local sin el prefijo NEXT_PUBLIC_.
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}