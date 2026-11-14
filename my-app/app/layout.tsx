import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import AppInstalable from "@/components/AppInstalable";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

// Un solo "metadata" en todo el archivo (si hay dos, el build falla con "the name `metadata` is defined multiple times").
export const metadata: Metadata = {
  title: "Amara",
  description: "Acompañamiento nutricional",
  manifest: "/manifest.webmanifest",
  applicationName: "Amara",
  appleWebApp: { capable: true, title: "Amara", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#047857",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={inter.variable}>
      <body className="font-sans antialiased">
        {children}
        <AppInstalable />
      </body>
    </html>
  );
}