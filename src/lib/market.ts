import { priceLabel } from "@/lib/promotion";

/** Listes du Marché ; les codes doivent rester identiques à ceux de la table « listings ». */
export const MARKET_CATEGORIES = {
  electronics: "Téléphones et électronique",
  fashion: "Mode et beauté",
  home: "Maison",
  vehicles: "Véhicules",
  food: "Alimentation",
  farming: "Agriculture et élevage",
  housing: "Logement et terrain",
  services: "Services et compétences",
  other: "Autre",
} as const;
export type MarketCategory = keyof typeof MARKET_CATEGORIES;

export const CONDITIONS = { new: "Neuf", used: "Occasion" } as const;
export type Condition = keyof typeof CONDITIONS;

export const CURRENCIES = {
  XOF: "FCFA (Afrique de l'Ouest)",
  XAF: "FCFA (Afrique centrale)",
  GNF: "Franc guinéen",
  NGN: "Naira",
  GHS: "Cedi",
  MAD: "Dirham marocain",
  EUR: "Euro",
  USD: "Dollar américain",
  CAD: "Dollar canadien",
} as const;
export type Currency = keyof typeof CURRENCIES;

/** Prix baissé à partir d'une quantité ; du plus petit lot au plus grand. */
export type Tier = { quantity: number; price: number };
/** Même calcul que « private.unit_price » dans la base, qui décide. */
export const unitPrice = (l: { price: number; tiers: Tier[] }, quantity: number) =>
  l.tiers.reduce((price, t) => (quantity >= t.quantity ? Math.min(price, t.price) : price), l.price);

export const PLANS = { month: "1 mois", year: "1 an" } as const;
export type Plan = keyof typeof PLANS;

export type OrderStatus = "pending" | "accepted" | "shipped" | "delivered" | "refused" | "cancelled";
export const ORDER_STATUS: Record<OrderStatus, string> = {
  pending: "En attente du vendeur",
  accepted: "Acceptée",
  shipped: "Expédiée",
  delivered: "Reçue",
  refused: "Refusée",
  cancelled: "Annulée",
};

export type QuoteRequestStatus = "open" | "closed" | "expired" | "pending" | "removed";
export const REQUEST_STATUS: Record<QuoteRequestStatus, string> = {
  open: "Ouverte",
  closed: "Fermée",
  expired: "Terminée",
  pending: "En vérification",
  removed: "Retirée par la modération",
};
export const quotesLabel = (n: number) => (n === 0 ? "Aucun devis" : n === 1 ? "1 devis reçu" : `${n} devis reçus`);

export const toOptions = (labels: Record<string, string>) => Object.entries(labels).map(([code, label]) => ({ code, label }));

export function moneyLabel(price: number, currency: Currency): string {
  if (price === 0) return "Gratuit";
  if (currency === "XOF" || currency === "XAF") return priceLabel(price);
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency, maximumFractionDigits: 0 }).format(price);
}

export const reviewsLabel = (n: number) => `${n} avis`;
export const averageLabel = (average: number) => `${String(average).replace(".", ",")} sur 5`;
export const missingLabel = (n: number) => (n > 1 ? `${n} membres déclarent avoir payé sans rien recevoir` : "1 membre déclare avoir payé sans rien recevoir");
