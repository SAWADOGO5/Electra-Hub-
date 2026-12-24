/** Traduit les erreurs techniques en phrases claires, sans rien révéler d'interne. */
const MESSAGES: Record<string, string> = {
  rate_limited: "Vous allez un peu vite. Patientez quelques minutes avant de recommencer.",
  username_reserved: "Ce nom d'utilisateur est réservé. Choisissez-en un autre.",
  too_young: "Il faut avoir au moins 18 ans pour rejoindre VELORA.",
  profile_incomplete: "Terminez d'abord votre profil.",
  empty_post: "Écrivez quelque chose ou ajoutez une photo.",
  not_shareable: "Seule une publication visible par tout le monde peut être partagée. Celle-ci ne l'est pas, ou n'existe plus.",
  news_gone: "Cette actualité n'est plus disponible.",
  post_removed: "Cette publication a été retirée par la modération : elle ne peut pas être modifiée.",
  sponsored_locked: "Le texte et les photos d'une publication sponsorisée ne peuvent pas changer tant que sa publicité est demandée ou en cours.",
  invalid_media: "Un fichier n'a pas pu être vérifié. Retirez-le puis ajoutez-le de nouveau.",
  invalid_parent: "Le commentaire auquel vous répondez n'existe plus.",
  suspended: "Votre compte est suspendu : cette action n'est pas possible.",
  already_requested: "Une demande est déjà en cours.",
  already_verified: "Votre compte est déjà vérifié.",
  badge_closed: "Les demandes de badge ne sont pas encore ouvertes.",
  not_sponsorable: "Seule une publication visible par tout le monde, sur un compte public, peut être boostée.",
  payment_in_review: "Votre paiement est en cours de vérification.",
  reference_used: "Ce numéro de transaction a déjà été utilisé.",
  proof_missing: "Indiquez votre prénom, votre nom, votre numéro, et ajoutez la capture d'écran.",
  assistant_busy: "L'assistant a reçu trop de questions aujourd'hui. Réessayez demain, ou contactez-nous ci-dessous.",
  not_enough_days: "Vous n'avez pas assez de jours offerts pour cette durée.",
  cannot_write: "Vous ne pouvez pas écrire à ce membre.",
  no_requests: "Ce membre reçoit seulement les messages des personnes qu'il suit.",
  request_waiting: "Attendez que ce membre accepte votre demande pour lui écrire de nouveau.",
  request_text_only: "Un premier message ne peut contenir que du texte.",
  cannot_add: "Une de ces personnes ne peut pas être ajoutée. Envoyez-lui plutôt le lien du groupe.",
  group_admin_only: "Seul un administrateur du groupe peut faire cela.",
  group_read_only: "Seuls les administrateurs du groupe peuvent écrire.",
  group_full: "Ce groupe est complet : 100 membres au maximum.",
  last_admin: "Nommez d'abord un autre administrateur.",
  page_gone: "Cette page n'existe plus, ou n'est pas à vous.",
  too_many_pages: "Vous avez déjà 5 pages, le maximum.",
  name_reserved: "Un nom de page ne peut pas contenir « VELORA » : il est réservé à l'équipe.",
  link_off: "Ce lien ne marche plus. Demandez-en un nouveau.",
  forbidden_item: "Cette annonce parle d'un produit ou d'un service interdit sur VELORA. Lisez les Règles de la communauté. Si c'est une erreur, contactez-nous depuis « Aide et contact ».",
  breached_password: "Ce mot de passe figure dans des listes de mots de passe volés sur d'autres sites. Choisissez-en un autre.",
  requests_off: "Pour vendre, activez d'abord « Demandes de message » dans Paramètres, « Confidentialité » : les acheteurs doivent pouvoir vous écrire.",
  cannot_review: "Vous pourrez laisser un avis quand ce vendeur aura répondu à votre message.",
  adults_only: "Cette fonction est réservée aux personnes de 18 ans ou plus.",
  content_gone: "Ce contenu n'existe plus.",
  protected_member: "Ce membre fait partie de l'équipe : vous ne pouvez pas le sanctionner.",
  // Codes de Supabase Auth
  captcha_failed: "La vérification anti-robot a été refusée. Attendez une nouvelle coche verte, puis réessayez. Si cela continue, écrivez-nous depuis « Besoin d'aide ? ».",
  invalid_credentials: "Adresse e-mail ou mot de passe incorrect.",
  email_not_confirmed: "Confirmez d'abord votre adresse e-mail grâce au lien que nous vous avons envoyé.",
  over_email_send_rate_limit: "Trop d'e-mails envoyés. Réessayez dans une heure.",
  over_request_rate_limit: "Trop de tentatives. Patientez quelques minutes.",
  weak_password: "Ce mot de passe est trop simple. Allongez-le ou mélangez lettres, chiffres et symboles.",
  same_password: "Choisissez un mot de passe différent de l'ancien.",
  email_address_invalid: "Cette adresse e-mail n'est pas acceptée.",
  // Codes PostgreSQL
  "23505": "C'est déjà pris.",
  "23514": "Une information n'a pas le bon format.",
  "42501": "Vous n'avez pas l'autorisation de faire cela.",
};

export function friendlyError(error: { message?: string; code?: string | undefined } | null | undefined): string {
  return (
    MESSAGES[error?.message ?? ""] ??
    MESSAGES[error?.code ?? ""] ??
    "Une erreur est survenue. Vérifiez votre connexion et réessayez."
  );
}
