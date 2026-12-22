import type { ReactionType } from "@/lib/types";

/** La première est celle du bouton principal. Chacune a sa couleur, lisible dans les deux thèmes. */
export const REACTIONS: { type: ReactionType; label: string; emoji: string; color: string }[] = [
  { type: "like", label: "J'aime", emoji: "👍", color: "text-emerald" },
  { type: "love", label: "J'adore", emoji: "❤️", color: "text-ruby" },
  { type: "care", label: "Tendresse", emoji: "🥰", color: "text-ruby" },
  { type: "fire", label: "Magnifique", emoji: "🔥", color: "text-amber" },
  { type: "bravo", label: "Bravo", emoji: "👏", color: "text-accent" },
  { type: "party", label: "Félicitations", emoji: "🎉", color: "text-amethyst" },
  { type: "laugh", label: "Drôle", emoji: "😂", color: "text-amber" },
  { type: "wow", label: "Waouh", emoji: "😮", color: "text-turquoise" },
  { type: "thanks", label: "Merci", emoji: "🙏", color: "text-sapphire" },
  { type: "support", label: "Soutien", emoji: "🤝", color: "text-emerald" },
  { type: "sad", label: "Triste", emoji: "😢", color: "text-sapphire" },
  { type: "angry", label: "En colère", emoji: "😡", color: "text-ruby" },
];

export type ReactionCounts = Partial<Record<ReactionType, number>>;

/** Totaux après le choix du membre, sans attendre une nouvelle lecture du serveur. */
export function withMine(counts: ReactionCounts, before: ReactionType | null, now: ReactionType | null): ReactionCounts {
  const next = { ...counts };
  if (before) next[before] = Math.max(0, (next[before] ?? 0) - 1);
  if (now) next[now] = (next[now] ?? 0) + 1;
  return next;
}

/** Les trois réactions les plus données, la plus fréquente d'abord. */
export const topReactions = (counts: ReactionCounts) =>
  REACTIONS.filter((r) => counts[r.type])
    .sort((a, b) => counts[b.type]! - counts[a.type]!)
    .slice(0, 3);
