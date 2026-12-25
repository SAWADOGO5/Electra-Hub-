"use client";

import { Heart } from "lucide-react";
import { useState } from "react";
import { saveListing } from "@/actions/shop";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";

/** Affichage immédiat, puis retour en arrière si le serveur refuse. */
export function SaveListing({ id, saved: initial }: { id: string; saved: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState("");
  async function toggle() {
    setError("");
    setSaved(!saved);
    const result = await saveListing(id, !saved).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    if (!result.ok) {
      setSaved(saved);
      setError(result.message ?? "");
    }
  }
  return (
    <div className="space-y-2">
      <Button variant="line" className="w-full" aria-pressed={saved} onClick={toggle}>
        <Heart className={`size-5 ${saved ? "fill-current text-ruby" : ""}`} aria-hidden />
        {saved ? "Dans vos favoris" : "Ajouter aux favoris"}
      </Button>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}
