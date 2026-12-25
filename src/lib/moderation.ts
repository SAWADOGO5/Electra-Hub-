/** Motifs communs aux signalements, aux retraits et aux suspensions. */
export const REASONS = {
  spam: "Spam",
  scam: "Arnaque",
  illegal: "Produit ou service interdit",
  harassment: "Harcèlement",
  hate: "Haine",
  violence: "Violence",
  nudity: "Nudité",
  child_safety: "Mise en danger d'un enfant",
  other: "Autre",
} as const;
export type Reason = keyof typeof REASONS;

export type ModerationAction = "dismiss" | "remove" | "restore" | "suspend" | "unsuspend";
/** Tout ce que le journal peut contenir. */
export type LogAction =
  | ModerationAction
  | "verify"
  | "refuse_verification"
  | "unverify"
  | "sponsor"
  | "refuse_sponsor"
  | "stop_sponsor"
  | "accept_sponsor"
  | "payment_received"
  | "payment_missing"
  | "refunded";
export const ACTION_LABELS: Record<LogAction, string> = {
  verify: "Badge accordé",
  refuse_verification: "Badge refusé",
  unverify: "Badge retiré",
  sponsor: "Publicité acceptée",
  accept_sponsor: "Publicité acceptée, à payer",
  payment_received: "Paiement reçu",
  payment_missing: "Paiement non reçu",
  refuse_sponsor: "Publicité refusée",
  refunded: "Paiement remboursé",
  stop_sponsor: "Publicité arrêtée",
  dismiss: "Classé sans suite",
  remove: "Contenu retiré",
  restore: "Contenu rétabli",
  suspend: "Compte suspendu",
  unsuspend: "Suspension levée",
};
export const KIND_LABELS = { post: "Publication", comment: "Commentaire", profile: "Profil", message: "Message privé", listing: "Annonce", review: "Avis", story: "Story", page: "Page", request: "Demande de devis" } as const;
export type TargetKind = keyof typeof KIND_LABELS;

/** Date de fin d'une suspension, en toutes lettres. */
export const suspensionEnd = (until: string | null) =>
  until
    ? `jusqu'au ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(new Date(until))} (heure GMT)`
    : "sans limite de durée";
