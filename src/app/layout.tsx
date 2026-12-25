import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Jost } from "next/font/google";
import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { decodeDisplay, DISPLAY_COOKIE } from "@/lib/display";
import { SITE_URL } from "@/lib/env";
import "./globals.css";

const body = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });
const title = Jost({ subsets: ["latin", "latin-ext"], variable: "--font-title", display: "swap" });

const TITLE = "VELORA · Réseau social africain, Marché et boutiques en ligne";
const DESCRIPTION =
  "VELORA, le réseau social né d'une vision africaine et ouvert au monde : publications, messages, groupes, Marché et boutiques. Inscription gratuite, léger sur votre forfait.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s · VELORA" },
  description: DESCRIPTION,
  openGraph: { siteName: "VELORA", locale: "fr_FR", type: "website", title: TITLE, description: DESCRIPTION, images: "/icons/velora-512.png" },
  // Code public donné par Google Search Console, à coller dans les réglages de Vercel.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
  applicationName: "VELORA",
  appleWebApp: { capable: true, title: "VELORA", statusBarStyle: "default" },
  icons: { icon: "/icons/velora-192.png", apple: "/icons/velora-apple-180.png" },
};
export async function generateViewport(): Promise<Viewport> {
  const { theme } = decodeDisplay((await cookies()).get(DISPLAY_COOKIE)?.value);
  return theme === "sombre" ? { themeColor: "#090807", colorScheme: "dark" } : { themeColor: "#ffffff", colorScheme: "light" };
}

/** Chrome propose l'installation une seule fois, parfois avant React : on la garde pour /installer. */
const KEEP_INSTALL = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.veloraInstall=e;dispatchEvent(new Event("velora-install"))})`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const display = decodeDisplay((await cookies()).get(DISPLAY_COOKIE)?.value);
  const nonce = /nonce-([^']+)/.exec((await headers()).get("content-security-policy") ?? "")?.[1];
  return (
    <html
      lang="fr"
      data-theme={display.theme}
      data-text={display.text_size}
      data-contrast={display.high_contrast ? "fort" : undefined}
      data-motion={display.reduce_motion ? "calme" : undefined}
      className={`${body.variable} ${title.variable}`}
    >
      <body className="min-h-dvh font-sans antialiased">
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: KEEP_INSTALL }} />
        {children}
      </body>
    </html>
  );
}
