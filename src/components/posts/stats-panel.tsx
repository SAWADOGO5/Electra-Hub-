"use client";

import { useEffect, useState } from "react";
import { loadPostStats } from "@/actions/anonymous";
import { formatCount } from "@/lib/locale";
import type { PostStats } from "@/lib/types";

const ROWS: [keyof PostStats, string][] = [
  ["views", "Personnes qui l'ont vue"],
  ["reactions", "Réactions"],
  ["comments", "Commentaires"],
  ["shares", "Partages"],
  ["saves", "Enregistrements"],
];
/** Mise en service du comptage des vues. */
const COUNTED_SINCE = "2026-12-24T20:00:00Z";

export function StatsPanel({ postId, createdAt }: { postId: string; createdAt: string }) {
  const [stats, setStats] = useState<PostStats | null | "failed">(null);
  useEffect(() => {
    let open = true;
    loadPostStats(postId)
      .then((value) => open && setStats(value ?? "failed"))
      .catch(() => open && setStats("failed"));
    return () => {
      open = false;
    };
  }, [postId]);
  return (
    <section aria-label="Statistiques" aria-busy={!stats} className="animate-rise space-y-2 rounded-2xl border border-line bg-raised p-4">
      {stats === "failed" ? (
        <p role="alert">Statistiques indisponibles. Vérifiez votre connexion et réessayez.</p>
      ) : (
        <dl className="space-y-2">
          {ROWS.map(([key, label]) => (
            <div key={key} className="flex items-baseline justify-between gap-4">
              <dt>{label}</dt>
              <dd className="font-semibold tabular-nums">{stats ? formatCount(stats[key]) : "…"}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="text-sm text-muted">
        Vous seul voyez ces chiffres. {Date.parse(createdAt) < Date.parse(COUNTED_SINCE) && "Les vues sont comptées depuis le 24 décembre 2026."}
      </p>
    </section>
  );
}
