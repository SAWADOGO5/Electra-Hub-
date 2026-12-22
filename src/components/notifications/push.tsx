"use client";

import { BellRing } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { signOut } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";
import { disablePush, enablePush, pushState, syncPush, type PushState } from "@/lib/push";

/** Garde l'inscription de l'appareil à jour ; n'affiche rien. */
export function PushSync({ me }: { me: string }) {
  useEffect(() => {
    syncPush(me).catch(() => {});
  }, [me]);
  return null;
}

/** Réglage des notifications de cet appareil. « compact » : seulement une invitation, si elles sont coupées. */
export function PushSettings({ me, compact = false }: { me: string; compact?: boolean }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    pushState(me)
      .then((value) => current && setState(value))
      .catch(() => current && setState("unsupported"));
    return () => {
      current = false;
    };
  }, [me]);

  async function change() {
    setBusy(true);
    setError("");
    if (state === "on") await disablePush().catch(() => {});
    else setError((await enablePush(me).catch(() => "Activation impossible. Réessayez.")) ?? "");
    setState(await pushState(me));
    setBusy(false);
  }

  if (!state || (compact && state !== "off")) return null;
  return (
    <div className={compact ? "sheet space-y-3 p-4" : "space-y-3"}>
      <div className="flex gap-3">
        <BellRing className="mt-0.5 size-6 shrink-0 text-accent" strokeWidth={1.6} aria-hidden />
        <div>
          <p className="font-semibold">Notifications du téléphone</p>
          <p className="text-sm text-muted">
            {state === "on" && "Activées sur cet appareil, même quand VELORA est fermé."}
            {state === "off" && "Soyez prévenu d'un commentaire ou d'un abonné, même quand VELORA est fermé."}
            {state === "blocked" &&
              "Votre navigateur les bloque. Dans Chrome : touchez l'icône à gauche de l'adresse, puis Autorisations, puis Notifications, et autorisez-les."}
            {state === "unsupported" &&
              "Ce navigateur ne les propose pas. Sur Android, ouvrez VELORA dans Chrome. Sur iPhone, ajoutez d'abord VELORA à l'écran d'accueil."}
          </p>
        </div>
      </div>
      {error && <Notice>{error}</Notice>}
      {(state === "on" || state === "off") && (
        <Button variant={state === "on" ? "line" : undefined} pending={busy} onClick={change}>
          {state === "on" ? "Désactiver sur cet appareil" : "Activer les notifications"}
        </Button>
      )}
    </div>
  );
}

/** Déconnexion : l'appareil cesse d'abord de recevoir les notifications du membre. */
export function SignOutForm({ children }: { children: ReactNode }) {
  return (
    <form
      action={async () => {
        await Promise.race([disablePush().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3_000))]);
        await signOut();
      }}
    >
      {children}
    </form>
  );
}
