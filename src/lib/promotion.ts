export const CATEGORIES = { person: "Personne", creator: "Créateur", business: "Entreprise ou organisation" } as const;
export type Category = keyof typeof CATEGORIES;

export const DAYS = [1, 3, 7, 14, 30] as const;
export const daysLabel = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;

export type AdStatus = "pending" | "awaiting_payment" | "active" | "refused" | "stopped";
export function adStatusLabel(status: AdStatus, endsAt: string | null): string {
  if (status === "pending") return "En attente de validation";
  if (status === "awaiting_payment") return "À payer";
  if (status === "refused") return "Refusée";
  if (status === "stopped") return "Arrêtée";
  if (endsAt && new Date(endsAt) <= new Date()) return "Terminée";
  return `En ligne jusqu'au ${new Date(endsAt!).toLocaleDateString("fr", { day: "numeric", month: "long", timeZone: "UTC" })}`;
}
export const isOpenAd = (status: AdStatus, endsAt: string | null) =>
  status === "pending" || status === "awaiting_payment" || (status === "active" && Boolean(endsAt) && new Date(endsAt!) > new Date());

export const OPERATORS = { orange: "Orange Money", moov: "Moov Money", wave: "Wave" } as const;
export type Operator = keyof typeof OPERATORS;
export type PaymentStatus = "submitted" | "confirmed" | "rejected" | "to_refund" | "refunded";
export const PAYMENT_STATUS: Record<PaymentStatus, string> = { submitted: "À vérifier", confirmed: "Reçu", rejected: "Non reçu", to_refund: "À rembourser", refunded: "Remboursé" };

/** Code à composer (Wave n'en a pas : tout se fait dans son application), une fois le numéro et le montant remplis. */
export const paymentCode = (template: string, number: string, amount: number) => template.replace("NUMERO", number).replace("MONTANT", String(amount));

/** 12500 → « 12 500 FCFA » */
export const priceLabel = (amount: number) => `${String(amount).replace(/\B(?=(\d{3})+$)/g, "\u00a0")}\u00a0FCFA`;
/** 70123456 → « 70 12 34 56 » */
export const phoneLabel = (digits: string) => digits.replace(/(\d{2})(?=\d)/g, "$1 ");
