export const CATEGORIES = { person: "Personne", creator: "Créateur", business: "Entreprise ou organisation" } as const;
export type Category = keyof typeof CATEGORIES;

export const DAYS = [1, 3, 7, 14, 30] as const;
export const daysLabel = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;

export type AdStatus = "pending" | "active" | "refused" | "stopped";
export function adStatusLabel(status: AdStatus, endsAt: string | null): string {
  if (status === "pending") return "En attente de validation";
  if (status === "refused") return "Refusée";
  if (status === "stopped") return "Arrêtée";
  if (endsAt && new Date(endsAt) <= new Date()) return "Terminée";
  return `En ligne jusqu'au ${new Date(endsAt!).toLocaleDateString("fr", { day: "numeric", month: "long", timeZone: "UTC" })}`;
}
export const isOpenAd = (status: AdStatus, endsAt: string | null) =>
  status === "pending" || (status === "active" && Boolean(endsAt) && new Date(endsAt!) > new Date());
