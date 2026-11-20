import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Next.js 16: este archivo se llama proxy.ts (antes middleware.ts) y va en la RAÍZ del proyecto (junto a la carpeta app y package.json), no dentro de otra carpeta.

const RUTAS_NUTRIOLOGO = ["/HomeNutri", "/MisPacientes", "/AddClient", "/ClientPlan", "/Cita", "/PerfilProfesional"];
const RUTAS_CLIENTE = ["/HomeClient", "/ProfileClient"];
const RUTAS_SUPER = ["/HomeSuper"];
const esRuta = (ruta: string, base: string) => ruta === base || ruta.startsWith(base + "/");

export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (items) => {
        items.forEach(({ name, value }) => request.cookies.set(name, value));
        respuesta = NextResponse.next({ request });
        items.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
      },
    },
  });

  // Al redirigir se conservan las cookies de sesión que Supabase haya renovado.
  const redirigir = (ruta: string) => {
    const r = NextResponse.redirect(new URL(ruta, request.url));
    respuesta.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  const { pathname } = request.nextUrl;
  // getUser valida la sesión con Supabase; getSession solo lee la cookie y no es seguro para decidir accesos.
  const { data: { user } } = await supabase.auth.getUser();

  // Recuperar contraseña: el enlace del correo abre /restablecer-contrasena con o sin sesión (la sesión de recuperación se crea ahí mismo).
  if (pathname === "/restablecer-contrasena") return respuesta;

  // Sin sesión: solo la landing y la página para pedir el enlace de recuperación son públicas.
  if (!user) return pathname === "/start" || pathname === "/" || pathname === "/olvide-contrasena" ? respuesta : redirigir("/start");

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("rol, debe_cambiar_contrasena, contrasena_temporal_vence")
    .eq("id", user.id)
    .maybeSingle();

  if (!perfil) {
    // Una cuenta bloqueada no puede leer su perfil (lo impide la base de datos): se cierra la sesión y se le avisa.
    const { data: bloqueada } = await supabase.rpc("cuenta_bloqueada");
    await supabase.auth.signOut();
    return redirigir(bloqueada === true ? "/start?motivo=bloqueada" : "/start");
  }

  // Supernutriólogo: solo su panel de gestión de nutriólogos.
  if (perfil.rol === "supernutriologo") {
    return RUTAS_SUPER.some((b) => esRuta(pathname, b)) ? respuesta : redirigir("/HomeSuper");
  }

  if (perfil.rol === "nutriologo") {
    return RUTAS_NUTRIOLOGO.some((b) => esRuta(pathname, b)) ? respuesta : redirigir("/HomeNutri");
  }

  // Cliente con contraseña temporal pendiente de cambio.
  if (perfil.debe_cambiar_contrasena) {
    const vence = perfil.contrasena_temporal_vence ? new Date(perfil.contrasena_temporal_vence) : null;
    if (vence && vence < new Date()) {
      await supabase.auth.signOut();
      return redirigir("/start?motivo=vencida");
    }
    return pathname === "/cambiar-contrasena" ? respuesta : redirigir("/cambiar-contrasena");
  }

  return RUTAS_CLIENTE.some((b) => esRuta(pathname, b)) ? respuesta : redirigir("/HomeClient");
}

export const config = {
  // Excluye la API (cada ruta valida su propia sesión), los archivos estáticos y los de la app instalable (manifest, service worker, pantalla sin conexión).
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
