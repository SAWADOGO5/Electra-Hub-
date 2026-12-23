import type { CommentsFrom, Visibility } from "@/lib/types";

export const VISIBILITY: { value: Visibility; label: string }[] = [
  { value: "public", label: "Tout le monde" },
  { value: "followers", label: "Mes abonnés" },
  { value: "private", label: "Moi uniquement" },
];
export const COMMENTS_FROM: { value: CommentsFrom; label: string }[] = [
  { value: "everyone", label: "Tout le monde" },
  { value: "followers", label: "Mes abonnés" },
  { value: "nobody", label: "Personne" },
];
