import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import AppInstalable from "@/components/AppInstalable";

export const metadata: Metadata = {
  title: "Amara",
  appleWebApp: { capable: true, title: "Amara", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#047857", viewportFit: "cover" };

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Amara",
  description: "Acompañamiento nutricional"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={inter.variable}>
      <AppInstalable />
      <body className="bg-stone-50 font-sans text-stone-900 antialiased">{children}</body>
    </html>
  );
}