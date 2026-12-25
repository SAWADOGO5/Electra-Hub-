/** Textes et liens des notifications : les mêmes dans l'application et sur le téléphone. */
export const NOTIFICATION_TEXT = {
  follow: "s'est abonné à vous.",
  follow_request: "demande à s'abonner à vous.",
  follow_accepted: "a accepté votre demande d'abonnement.",
  reaction: "a réagi à votre publication.",
  comment: "a commenté votre publication.",
  reply: "a répondu à votre commentaire.",
  share: "a partagé votre publication.",
  referral: "a publié grâce à votre invitation : vous gagnez 1 jour de publicité.",
  message: "vous a envoyé un message.",
  message_request: "souhaite vous écrire.",
  group_message: "a écrit dans votre groupe.",
  group_added: "vous a ajouté à un groupe.",
  review: "a donné son avis sur vous comme vendeur.",
  review_reply: "a répondu à votre avis.",
  admin_ad: "demande une publicité. À valider.",
  admin_payment: "dit avoir payé sa publicité. À vérifier.",
  admin_badge: "demande le badge vert. À examiner.",
  admin_shop: "dit avoir payé l'abonnement de sa boutique. À vérifier.",
  shop_active: "Votre abonnement est payé : votre boutique est ouverte.",
  shop_payment_missing: "Le paiement de votre boutique n'a pas été retrouvé. Vérifiez le numéro de transaction.",
  shop_ending: "Votre boutique ferme bientôt. Renouvelez l'abonnement pour la garder ouverte.",
  shop_ended: "Votre boutique est fermée : l'abonnement est fini. Vos produits sont gardés.",
  order_new: "a passé une commande dans votre boutique.",
  order_update: "a répondu à votre commande.",
  order_received: "a bien reçu sa commande.",
  order_cancelled: "a annulé sa commande.",
  quote_request: "demande un devis au Marché.",
  quote_new: "a répondu à votre demande de devis.",
  verified: "Votre compte est vérifié. Le badge apparaît à côté de votre nom.",
  verification_refused: "Votre demande de badge a été refusée.",
  unverified: "Votre badge de vérification a été retiré.",
  badge_ending: "Votre badge s'arrête bientôt. Renouvelez-le pour le garder.",
  badge_ended: "Votre badge est arrivé à sa fin. Vous pouvez le reprendre.",
  sponsor_to_pay: "Votre publicité est acceptée. Il reste à la payer.",
  payment_missing: "Votre paiement n'a pas été retrouvé. Vérifiez le numéro de transaction.",
  sponsor_active: "Votre publicité est en ligne.",
  sponsor_refused: "Votre demande de publicité a été refusée.",
  sponsor_stopped: "Votre publicité a été arrêtée.",
};
export type NotificationType = keyof typeof NOTIFICATION_TEXT;

export const isAdNotification = (type: NotificationType) => type.startsWith("sponsor") || type === "payment_missing";

export function notificationUrl(type: NotificationType, username: string | null | undefined, postId: string | null): string {
  if (type === "admin_badge") return "/moderation?vue=badges";
  // Sans publication, le paiement concerne le badge.
  if (type === "payment_missing" && !postId) return "/verification";
  if (type === "admin_shop") return "/moderation?vue=boutiques";
  if (type.startsWith("shop_")) return "/marche/boutique";
  if (type === "quote_request") return "/marche/devis";
  if (type === "quote_new") return "/marche/devis?vue=miennes";
  if (type === "order_update") return "/marche/commandes";
  if (type.startsWith("order_")) return "/marche/commandes?vue=ventes";
  if (type.startsWith("admin_")) return "/moderation?vue=publicites";
  if (type.startsWith("group_")) return "/messages";
  if (!username) return isAdNotification(type) ? "/promouvoir" : "/verification";
  if (type === "message" || type === "message_request") return `/messages/${username}`;
  if (type === "referral") return "/parrainage";
  if (type === "review") return "/marche/mes-annonces";
  if (type === "review_reply") return "/marche/avis";
  if (postId) return `/publication/${postId}`;
  return type === "follow_request" ? "/demandes" : `/u/${username}`;
}

export type PushMessage = { title: string; body: string; url: string; tag: string; always?: boolean };

/** Ni le texte d'un commentaire, d'une publication ou d'un message : l'écran verrouillé est visible par d'autres. */
export function pushMessage(n: {
  type: NotificationType;
  post_id: string | null;
  actor: { username: string; display_name: string } | null;
  group?: { id: string; name: string } | null;
}): PushMessage {
  if (n.group) {
    const who = n.actor?.display_name ?? "Un membre";
    return {
      title: "VELORA",
      body: n.type === "group_added" ? `${who} vous a ajouté au groupe « ${n.group.name} ».` : `${who} a écrit dans « ${n.group.name} ».`,
      url: `/groupes/${n.group.id}`,
      tag: `group:${n.group.id}`,
    };
  }
  const url = notificationUrl(n.type, n.actor?.username, n.post_id);
  return {
    title: "VELORA",
    body: `${n.actor ? `${n.actor.display_name} ` : ""}${NOTIFICATION_TEXT[n.type]}`,
    url,
    // Même étiquette : la nouvelle remplace l'ancienne au lieu de remplir l'écran.
    tag: `${n.type}:${n.actor?.username ?? ""}:${n.post_id ?? ""}`,
  };
}

export const WELCOME: PushMessage = {
  title: "VELORA",
  body: "C'est activé. Vous serez prévenu ici, même quand VELORA est fermé.",
  url: "/notifications",
  tag: "welcome",
  always: true,
};
