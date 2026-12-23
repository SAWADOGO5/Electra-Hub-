"use client";

import { useState } from "react";
import { savePost } from "@/actions/posts";
import type { Post } from "@/lib/types";

/** Affichage immédiat, puis retour en arrière si le serveur refuse. */
export function useSaved(post: Post) {
  const [saved, setSaved] = useState(post.is_saved);
  const [error, setError] = useState("");
  async function toggleSaved() {
    setError("");
    setSaved(!saved);
    const result = await savePost(post.id, !saved).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    if (!result.ok) {
      setSaved(saved);
      setError(result.message ?? "");
    }
  }
  return { saved, toggleSaved, error };
}
