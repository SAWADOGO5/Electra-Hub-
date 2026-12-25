import type { Display } from "@/lib/display";
import type { Gem } from "@/components/ui/gems";
import type { LogAction, Reason, TargetKind } from "@/lib/moderation";
import type { Condition, Currency, MarketCategory, OrderStatus, Plan, QuoteRequestStatus, Tier } from "@/lib/market";
import type { PageCategory } from "@/lib/pages";
import type { AdStatus, Category, Operator, PaymentStatus } from "@/lib/promotion";

export type Visibility = "public" | "followers" | "private";
/** Qui peut commenter une publication. */
export type CommentsFrom = "everyone" | "followers" | "nobody";
export type ReactionType = 
  | "like"
  | "love"
  | "care"
  | "fire"
  | "bravo"
  | "party"
  | "laugh"
  | "wow"
  | "thanks"
  | "support"
  | "sad"
  | "angry";

/** Service ou lien d'un profil ou d'une page ; l'adresse d'un service peut être vide. */
export type Entry = { label: string; url: string };
export type About = { skills: string[]; services: Entry[]; links: Entry[] };

export type Profile = About & {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  cover_path: string | null;
  country: string | null;
  language: string;
  is_private: boolean;
  account_type: "standard" | "creator" | "business";
  is_verified: boolean;
  followers_count: number;
  following_count: number;
  posts_count: number;
  created_at: string;
};

export type Suspension = { reason: Reason; until: string | null };
/** Le membre connecté : son profil, son rôle et son éventuelle suspension. */
export type Account = Profile & { role: "moderator" | "admin" | null; suspension: Suspension | null };

/** Le strict nécessaire pour afficher un membre dans une liste. */
export type Person = Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "is_verified">;

export type Media = {
  /** Photo ; pour un réel, l'image d'aperçu de la vidéo. */
  path: string;
  width: number;
  height: number;
  alt: string;
  position: number;
  video_path: string | null;
  video_seconds: number | null;
};

/** Le strict nécessaire pour signer une publication au nom d'une page. */
export type PageRef = { id: string; name: string; avatar_path: string | null };
export type MemberPage = PageRef & About & {
  country: string | null;
  language: string | null;
  category: PageCategory;
  bio: string;
  cover_path: string | null;
  followers_count: number;
  posts_count: number;
  created_at: string;
  /** Retirée par la modération : seul son propriétaire la voit encore. */
  removed_at: string | null;
  owner: Pick<Person, "id" | "username">;
  /** Une boutique : la page vend au Marché. Ces lignes sont vides sinon. */
  is_shop: boolean;
  city: string;
  address: string;
  hours: string;
  delivery: string;
  /** Visible sans compte et par Google, si le vendeur l'a choisi. */
  on_web: boolean;
};

export type Post = {
  id: string;
  body: string;
  visibility: Visibility;
  reactions_count: number;
  comments_count: number;
  created_at: string;
  /** Retiré par la modération : seul l'auteur le voit encore. */
  removed_at: string | null;
  /** Date de la dernière modification du texte. */
  edited_at: string | null;
  pinned_at: string | null;
  /** Dans la corbeille : seul l'auteur la voit, pendant 30 jours. */
  trashed_at: string | null;
  comments_from: CommentsFrom;
  /** Le lecteur a-t-il le droit de commenter ? */
  can_comment: boolean;
  shares_count: number;
  is_share: boolean;
  /** Publication partagée ; vide si elle n'est plus visible. */
  original: SharedPost | null;
  link_url: string | null;
  link_title: string | null;
  link_source: string | null;
  author: Person;
  /** Publiée au nom de cette page ; « author » est alors son propriétaire. */
  page: PageRef | null;
  media: Media[];
  my_reaction: ReactionType | null;
  reaction_counts: Partial<Record<ReactionType, number>>;
  is_saved: boolean;
};

export type PostStats = Record<"views" | "reactions" | "comments" | "shares" | "saves", number>;
/** Tableau « Statistiques » : « people » et « new_followers » portent sur 28 jours. */
export type MyStats = PostStats &
  Record<"people" | "followers" | "new_followers" | "posts", number> & {
    recent: ({ id: string; body: string; created_at: string } & Omit<PostStats, "saves">)[];
  };
export type SharedPost = Pick<Post, "id" | "body" | "created_at" | "author" | "page" | "media" | "link_url" | "link_title" | "link_source">;

/** Réglages du membre, dans la table « profile_private ». */
export type Settings = Display & {
  ads_by_country: boolean;
  message_requests: boolean;
  data_saver: boolean;
  sounds: boolean;
  post_visibility: Visibility;
  post_comments: CommentsFrom;
  notify_reactions: boolean;
  notify_comments: boolean;
  notify_follows: boolean;
  notify_shares: boolean;
  notify_messages: boolean;
};
export type Device = { id: string; user_agent: string | null; created_at: string; last_at: string; is_current: boolean };

export type Notification = {
  id: string;
  type:
    | "follow"
    | "follow_request"
    | "follow_accepted"
    | "reaction"
    | "comment"
    | "reply"
    | "share"
    | "verified"
    | "verification_refused"
    | "unverified"
    | "badge_ending"
    | "badge_ended"
    | "admin_badge"
    | "sponsor_active"
    | "sponsor_refused"
    | "sponsor_stopped"
    | "sponsor_to_pay"
    | "payment_missing"
    | "admin_ad"
    | "admin_payment"
    | "referral"
    | "review"
    | "review_reply"
    | "admin_shop"
    | "shop_active"
    | "shop_payment_missing"
    | "shop_ending"
    | "shop_ended"
    | "order_new"
    | "order_update"
    | "order_received"
    | "order_cancelled"
    | "quote_request"
    | "quote_new";
  created_at: string;
  read_at: string | null;
  post_id: string | null;
  actor_id: string | null;
  /** Vide quand la notification vient de VELORA. */
  actor: Person | null;
  post: { body: string } | null;
  comment: { body: string; media_seconds: number | null } | null;
};

export type Comment = {
  id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  /** Commentaire vocal ; le texte est alors vide. */
  media_path: string | null;
  media_seconds: number | null;
  /** Retiré par la modération : seul l'auteur le voit encore. */
  removed_at: string | null;
  author: Person;
};

/** Une photo, ou un texte sur un fond coloré. Disparaît après 24 heures. */
export type Story = {
  id: string;
  body: string;
  color: Gem | null;
  visibility: Visibility;
  media_path: string | null;
  created_at: string;
  removed_at: string | null;
  seen: boolean;
};
/** « last » : dernière story, montrée sur la carte. */
export type StoryAuthor = Person & { unseen: boolean; last?: { media_path: string | null; color: Gem | null; body: string } };

export type Moderation = {
  queue: {
    kind: TargetKind;
    id: string;
    reasons: Reason[];
    first_at: string;
    removed: boolean;
    body: string;
    media: Pick<Media, "path" | "width" | "height" | "alt">[];
    author: Person;
    author_suspended: boolean;
    author_removed: number;
  }[];
  suspended: (Suspension & { created_at: string; person: Person })[];
  history: {
    id: number;
    kind: TargetKind;
    target_id: string;
    action: LogAction;
    reason: Reason | null;
    until: string | null;
    excerpt: string;
    created_at: string;
    member: string;
    moderator: string | null;
    can_restore: boolean;
  }[];
};

export type Ad = {
  id: string;
  post_id: string;
  status: AdStatus;
  country: string | null;
  days: number;
  ends_at: string | null;
  reach: number;
  /** FCFA ; vide = gratuite. */
  amount: number | null;
};
/** Vide pour un ancien paiement ou un compte supprimé. */
export type Payer = { first_name: string | null; last_name: string | null; phone: string | null; proof: string | null };
export type PaymentDetails = { holder: string } & Record<Operator, string | null> & Record<"orange_code" | "moov_code", string>;
export type PaymentSettings = PaymentDetails & {
  enabled: boolean;
  prices: Record<string, number>;
  /** FCFA pour un an ; vide = demandes de badge fermées. */
  badge_price: number | null;
  /** FCFA ; vides = ouverture de boutiques fermée. */
  shop_month: number | null;
  shop_year: number | null;
  payments: (Payer & { id: string; badge: boolean; shop: boolean; amount: number; operator: Operator; reference: string; status: PaymentStatus; created_at: string; username: string | null })[];
};
export type DeclaredPayment = Payer & { id: string; operator: Operator; reference: string; created_at: string };
export type MyAd = Ad & { note: string; post: { body: string } | null; payments: { status: PaymentStatus; reference: string }[] };
export type AdminRequests = {
  verifications: { id: string; category: Category; evidence: string; created_at: string; amount: number | null; renewal: boolean; payment: DeclaredPayment | null; member_since: string; person: Person }[];
  verified: Person[];
  shops: { id: string; plan: Plan; amount: number; person: Person; page: { id: string; name: string } | null; payment: DeclaredPayment }[];
  ads: (Ad & { person: Person; body: string; allowed: boolean; payment: DeclaredPayment | null; media: Pick<Media, "path" | "width" | "height" | "alt">[] })[];
};

/** Annonce dans un groupe ; l'auteur est la personne concernée. */
export type GroupEvent = "created" | "joined" | "left" | "removed";
export type Message = {
  id: string;
  author_id: string;
  body: string;
  media_path: string | null;
  media_width: number | null;
  media_height: number | null;
  /** Durée d'un message vocal ; vide pour une photo. */
  media_seconds: number | null;
  created_at: string;
  updated_at: string;
  /** Supprimé par son auteur : le contenu est effacé. */
  deleted_at: string | null;
  /** Retiré par la modération : seul l'auteur le voit encore. */
  removed_at: string | null;
  /** Dans un groupe seulement. */
  author?: Person;
  event?: GroupEvent | null;
};
type LastMessage = { body: string; photo: boolean; voice: boolean; deleted: boolean; mine: boolean; created_at: string };
export type Group = {
  id: string;
  name: string;
  photo_path: string | null;
  unread: boolean;
  muted: boolean;
  at: string;
  last: (LastMessage & { author: string; event: GroupEvent | null }) | null;
};
export type GroupDetails = {
  id: string;
  name: string;
  description: string;
  photo_path: string | null;
  admins_only: boolean;
  /** Suis-je administrateur ? */
  admin: boolean;
  muted: boolean;
  /** Réservé aux administrateurs ; vide = lien désactivé. */
  invite_code: string | null;
  members: { person: Person; admin: boolean }[];
};
export type GroupPreview = { id: string; name: string; description: string; photo_path: string | null; members: number; member: boolean };
export type Conversation = {
  id: string;
  person: Person;
  /** Demande reçue d'un inconnu, à accepter ou refuser. */
  request: boolean;
  last: LastMessage;
  unread: boolean;
};
export type ConversationState = { id: string | null; request: boolean; write: "yes" | "request" | "waiting" | "no" };
export type Badges = { requests: number; unread: number; messages: number };
export type Referral = { created_at: string; validated_at: string | null; person: Person | null };

export type Listing = {
  id: string;
  title: string;
  description: string;
  /** Sans décimales ; 0 = gratuit. */
  price: number;
  currency: Currency;
  category: MarketCategory;
  condition: Condition | null;
  country: string;
  city: string;
  sold_at: string | null;
  /** Retirée par la modération : seul le vendeur la voit encore. */
  removed_at: string | null;
  /** Cachée en attendant la décision de la modération. */
  pending: boolean;
  created_at: string;
  seller: Person;
  media: Pick<Media, "path" | "width" | "height" | "position">[];
  /** Vide pour une petite annonce : le reste ne concerne que les boutiques. */
  page: (PageRef & { on_web: boolean }) | null;
  /** Vide = non suivi. */
  stock: number | null;
  min_quantity: number;
  tiers: Tier[];
  /** D'autres boutiques peuvent le reprendre ; ce vendeur expédie à leurs clients. */
  resale: boolean;
  /** Produit repris chez un fournisseur. */
  source_id: string | null;
};
export type CartLine = { listing_id: string; quantity: number; /** Vide : plus en vente. */ listing: Listing | null };
export type ShopSubscription = {
  id: string;
  plan: Plan | "trial";
  amount: number | null;
  status: "awaiting_payment" | "active";
  note: string;
  ends_at: string | null;
  payments: { status: PaymentStatus }[];
};
export type Order = {
  id: string;
  number: number;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
  page_id: string | null;
  shop_name: string;
  currency: Currency;
  total: number;
  /** Vides 90 jours après la fin de la commande. */
  recipient: string;
  phone: string;
  address: string;
  note: string;
  answer: string;
  /** L'autre personne : l'acheteur si je vends, sinon le vendeur. */
  person: Person;
  /** Déjà transmise au fournisseur. */
  forwarded: boolean;
  items: { listing_id: string | null; title: string; quantity: number; unit_price: number; photo: string | null; supplier_price: number | null }[];
};
export type SellerSummary = { since: string; listings: number; reviews: number; average: number | null; not_received: number };
export type Quote = {
  id: string;
  /** Par pièce, dans la monnaie de la demande. */
  price: number;
  message: string;
  updated_at: string;
  ordered: boolean;
  person: Person;
  shop: PageRef;
  summary: SellerSummary | null;
};
export type QuoteRequest = {
  id: string;
  title: string;
  description: string;
  quantity: number;
  budget: number | null;
  currency: Currency;
  category: MarketCategory;
  country: string;
  city: string;
  created_at: string;
  expires_at: string;
  status: QuoteRequestStatus;
  person: Person;
  /** Tous les devis si la demande est à moi, sinon le mien seulement. */
  quotes: Quote[];
};
export type Review = {
  id: string;
  title: string;
  rating: number;
  /** Faux : l'acheteur déclare avoir payé sans rien recevoir. */
  received: boolean;
  body: string;
  reply: string | null;
  created_at: string;
  removed_at: string | null;
  author: Person;
};
export type MarketContact = {
  seller: Person;
  title: string;
  created_at: string;
  /** Le vendeur a répondu : l'avis est ouvert. */
  answered: boolean;
  review: (Pick<Review, "id" | "rating" | "received" | "body" | "reply"> & { removed: boolean }) | null;
};

/** Position dans une liste, pour charger la suite. */
export type Cursor = { at: string; id: string };

/** Réponse uniforme de toutes les actions serveur. */
export type ActionState = { ok: boolean; message?: string; fields?: Record<string, string> };

/** Ce qu'un visiteur sans compte peut voir (fonctions « web_… » de la base). */
export type WebProduct = Pick<Listing, "id" | "title" | "price" | "currency" | "tiers" | "min_quantity" | "stock" | "city"> & { photos: Pick<Media, "path" | "width" | "height">[] };
export type WebShopRef = Pick<MemberPage, "id" | "name" | "bio" | "avatar_path" | "city" | "country">;
export type WebShop = WebShopRef & Pick<MemberPage, "address" | "hours" | "delivery"> & { products: WebProduct[] };
export type WebProductDetails = WebProduct & Pick<Listing, "description" | "category" | "condition" | "country"> & { shop: Pick<MemberPage, "id" | "name" | "avatar_path" | "delivery"> };
