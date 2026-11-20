// Dirección pública del sitio para los enlaces de los correos (restablecer / crear contraseña).
// En Vercel define NEXT_PUBLIC_SITE_URL = https://softwareamara.vercel.app ; si no existe, se usa la dirección desde donde se abrió la página.
export function urlSitio(origenActual?: string): string {
  const fija = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  return fija || origenActual || "";
}
