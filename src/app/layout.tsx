import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Jost } from "next/font/google";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { SITE_URL } from "@/lib/env";
import "./globals.css";

const body = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });
const title = Jost({ subsets: ["latin", "latin-ext"], variable: "--font-title", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "VELORA · Connect the world", template: "%s · VELORA" },
  description: "Le réseau social premium, pensé en Afrique et ouvert au monde.",
  applicationName: "VELORA",
  appleWebApp: { capable: true, title: "VELORA", statusBarStyle: "black" },
  icons: { icon: "/icons/velora-192.png", apple: "/icons/velora-apple-180.png" },
};
export const viewport: Viewport = { themeColor: "#090807", colorScheme: "dark" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get("velora-theme")?.value === "ivoire" ? "ivoire" : "nuit";
  return (
    <html lang="fr" data-theme={theme} className={`${body.variable} ${title.variable}`}>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
