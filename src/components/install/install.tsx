"use client";

import { CheckCircle2, Download, Hourglass } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window {
    /** Gardé par le petit script de app/layout.tsx : Chrome l'envoie parfois avant la fin du chargement. */
    veloraInstall?: InstallEvent | undefined;
  }
}

type Device = "android" | "integre" | "iphone" | "ordinateur";
function device(): Device {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1)) return "iphone";
  if (!/Android/.test(ua)) return "ordinateur";
  // Facebook, Instagram, TikTok… ouvrent les liens dans leur propre fenêtre, qui ne sait pas installer.
  return /FBAN|FBAV|Instagram|TikTok|musical_ly|; wv\)/.test(ua) ? "integre" : "android";
}

const STEPS: Record<Exclude<Device, "integre">, string[]> = {
  android: ["Ouvrez cette page dans Chrome.", "Touchez les trois points ⋮ en haut à droite.", "Touchez « Ajouter à l'écran d'accueil », puis « Installer »."],
  iphone: ["Ouvrez cette page dans Safari.", "Touchez le bouton Partager (un carré avec une flèche vers le haut).", "Touchez « Sur l'écran d'accueil », puis « Ajouter »."],
  ordinateur: ["Ouvrez cette page dans Chrome ou Edge.", "Cliquez sur l'icône d'installation, à droite de la barre d'adresse.", "Cliquez sur « Installer »."],
};

const never = () => () => {};

export function Install() {
  const on = useSyncExternalStore<Device | null>(never, device, () => null);
  const opened = useSyncExternalStore(never, () => window.matchMedia("(display-mode: standalone)").matches, () => false);
  const [offer, setOffer] = useState<InstallEvent>();
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    const ready = () => setOffer(window.veloraInstall);
    const done = () => setAccepted(true);
    ready();
    window.addEventListener("velora-install", ready);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("velora-install", ready);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  async function install() {
    if (!offer) return;
    await offer.prompt();
    const { outcome } = await offer.userChoice;
    // Chrome n'accepte qu'une demande par événement.
    window.veloraInstall = undefined;
    setOffer(undefined);
    if (outcome === "accepted") setAccepted(true);
  }

  if (opened) {
    return (
      <p role="status" className="flex items-center gap-3">
        <CheckCircle2 className="size-6 shrink-0 text-emerald" aria-hidden />
        Vous utilisez déjà l&apos;application VELORA.
      </p>
    );
  }
  // Accepter ne prouve pas que l'icône est là : le téléphone finit seul, et peut échouer sans prévenir la page.
  if (accepted) {
    return (
      <div className="space-y-3">
        <p role="status" className="flex items-center gap-3">
          <Hourglass className="size-6 shrink-0 text-accent" aria-hidden />
          Installation demandée. Votre téléphone la termine, cela peut prendre une ou deux minutes.
        </p>
        {on === "android" && (
          <>
            <p>L&apos;icône n&apos;apparaît pas ?</p>
            <ol className="list-decimal space-y-2 pl-5">
              <li>Cherchez « VELORA » dans la liste de toutes vos applications.</li>
              <li>Dans les paramètres du téléphone, ouvrez Applications, Chrome, Autorisations, et autorisez les raccourcis sur l&apos;écran d&apos;accueil si ce choix existe.</li>
              <li>Revenez ici, touchez ⋮ en haut de Chrome, puis « Ajouter à l&apos;écran d&apos;accueil ».</li>
            </ol>
          </>
        )}
      </div>
    );
  }
  if (!on) return <div className="min-h-12" />;
  if (offer) {
    return (
      <Button onClick={() => void install()} className="w-full">
        <Download className="size-5" aria-hidden />
        Installer VELORA
      </Button>
    );
  }
  if (on === "integre") {
    return (
      <div className="space-y-3">
        <p>Cette fenêtre ne peut pas installer VELORA. Ouvrez la page dans Chrome :</p>
        <a href={`intent://${window.location.host}/installer#Intent;scheme=https;package=com.android.chrome;end`} className={buttonClass("gold", "w-full")}>
          Ouvrir dans Chrome
        </a>
      </div>
    );
  }
  return (
    <ol className="list-decimal space-y-2 pl-5">
      {STEPS[on].map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  );
}
