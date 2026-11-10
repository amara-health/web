import type { MetadataRoute } from "next";

// Next sirve esto en /manifest.webmanifest. Es lo que permite "Instalar app" en Android y "Agregar a pantalla de inicio" en iPhone.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Amara · Nutrición",
    short_name: "Amara",
    description: "Dietas, citas y seguimiento nutricional.",
    lang: "es-MX",
    start_url: "/start",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fafaf9",
    theme_color: "#047857",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
