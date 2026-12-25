import { PAGE_CATEGORIES, type PageCategory } from "@/lib/pages";
import { z } from "zod";
import { parseLink } from "@/lib/links";
import type { Entry } from "@/lib/types";
import { REASONS, type Reason } from "@/lib/moderation";
import { COUNTRY_CODES, LANGUAGES } from "@/lib/locale";
import { CONDITIONS, CURRENCIES, MARKET_CATEGORIES, type Condition, type Currency, type MarketCategory, PLANS, type Plan, type Tier } from "@/lib/market";

export const LIMITS = { post: 5000, comment: 2000, message: 2000, voice: 180, voiceComment: 60, reel: 60, reelBytes: 25 * 1024 * 1024, story: 300, bio: 300, entries: 10, name: 60, images: 4, title: 80, listing: 2000, contact: 500, review: 1000, password: 10 } as const;

/** Nombre de messages chargés à la fois dans une conversation. */
export const MESSAGES_PAGE = 40;

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Adresse e-mail invalide."));
export const passwordSchema = z
  .string()
  .min(LIMITS.password, `Au moins ${LIMITS.password} caractères.`)
  .max(72, "72 caractères maximum.");

/** Preuve anti-robot ajoutée au formulaire par Turnstile ; Supabase la vérifie. */
export function captchaToken(form: FormData): { captchaToken?: string } {
  const token = form.get("cf-turnstile-response");
  return typeof token === "string" && token ? { captchaToken: token.slice(0, 2048) } : {};
}

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9_.]{1,28}[a-z0-9]$/,
    "3 à 30 caractères : lettres sans accent, chiffres, point ou tiret bas.",
  );

const displayName = z.string().trim().min(1, "Indiquez votre nom.").max(LIMITS.name, "60 caractères maximum.");
const country = z.enum(COUNTRY_CODES, "Choisissez votre pays.");
const language = z.enum(LANGUAGES.map((l) => l.code) as ["fr", ...string[]], "Choisissez une langue.");

/** Âge révolu à une date donnée. */
export function ageOn(birth: string, today = new Date()): number {
  const [y = 0, m = 0, d = 0] = birth.split("-").map(Number);
  const passed = today.getUTCMonth() + 1 > m || (today.getUTCMonth() + 1 === m && today.getUTCDate() >= d);
  return today.getUTCFullYear() - y - (passed ? 0 : 1);
}

export const signupSchema = z.object({ email: emailSchema, password: passwordSchema });
export const onboardingSchema = z.object({
  username: usernameSchema,
  display_name: displayName,
  birth_date: z.iso
    .date("Indiquez votre date de naissance.")
    .refine((v) => ageOn(v) < 120, "Vérifiez votre date de naissance.")
    .refine((v) => ageOn(v) >= 18, "Il faut avoir au moins 18 ans pour rejoindre VELORA."),
  country,
  language,
});
/** « maboutique.com » devient « https://maboutique.com ». Rend null si ce n'est pas une adresse de site. */
export function toLink(value: string): string | null {
  const text = value.trim();
  const url = parseLink(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+:\d/.test(text) ? text : `https://${text}`);
  return url && url.hostname.includes(".") && url.href.length <= 300 ? url.href : null;
}

/** Les lignes d'un formulaire, envoyées en texte JSON. Les lignes vides sont ignorées. */
const entries = (kind: "service" | "link") =>
  z.string().max(20_000).default("[]").transform((text, ctx): Entry[] => {
    const wrong = (message: string) => {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    };
    let rows: unknown;
    try {
      rows = JSON.parse(text);
    } catch {
      return wrong("Cette liste n'a pas pu être lue. Réessayez.");
    }
    const list = z.array(z.object({ label: z.string().trim(), url: z.string().trim() })).safeParse(rows);
    if (!list.success) return wrong("Cette liste n'a pas pu être lue. Réessayez.");
    const out: Entry[] = [];
    for (const { label, url } of list.data) {
      if (!label && !url) continue;
      const link = url ? toLink(url) : "";
      if (link === null) return wrong(`Cette adresse n'est pas correcte : « ${url.slice(0, 60)} ». Exemple : maboutique.com`);
      if (kind === "service" && !label) return wrong("Écrivez le nom de chaque service.");
      if (kind === "link" && !link) return wrong(`Ajoutez l'adresse du lien « ${label.slice(0, 60)} ».`);
      if (label.length > LIMITS.name) return wrong("60 caractères maximum pour un nom.");
      out.push({ label: label || new URL(link).hostname.replace(/^www\./, "").slice(0, LIMITS.name), url: link });
    }
    return out.length > LIMITS.entries ? wrong("10 lignes maximum.") : out;
  });
const aboutFields = {
  skills: z
    .string()
    .default("")
    .transform((v) => [...new Set(v.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean))])
    .pipe(z.array(z.string().max(40, "40 caractères maximum par compétence. Séparez-les par une virgule.")).max(LIMITS.entries, "10 compétences maximum.")),
  services: entries("service"),
  links: entries("link"),
};
export const profileSchema = z.object({
  username: usernameSchema,
  display_name: displayName,
  bio: z.string().trim().max(LIMITS.bio, "300 caractères maximum."),
  country,
  language,
  ...aboutFields,
});
const visibilitySchema = z.enum(["public", "followers", "private"]);
const commentsFromSchema = z.enum(["everyone", "followers", "nobody"]);
const postMediaSchema = z
  .array(
    z.object({
      path: z.string().max(200),
      width: z.int().min(1).max(10000),
      height: z.int().min(1).max(10000),
      alt: z.string().trim().max(300),
    }),
  )
  .max(LIMITS.images, "4 photos maximum.");
/** Publier au nom d'une page : elle est toujours visible par tout le monde. */
const asPage = z.uuid().nullable().default(null);
export const postSchema = z
  .object({
    page: asPage,
    comments: commentsFromSchema,
    /** Publication ou actualité partagée. */
    shared: z.uuid().nullable(),
    link: z.url().max(1000).nullable(),
    body: z.string().trim().max(LIMITS.post, "5 000 caractères maximum."),
    visibility: visibilitySchema,
    media: postMediaSchema,
  })
  .refine((p) => p.body || p.media.length || p.shared || p.link, "Écrivez quelque chose ou ajoutez une photo.");
export const reelSchema = z.object({
  page: asPage,
  body: z.string().trim().max(LIMITS.post, "5 000 caractères maximum."),
  visibility: visibilitySchema,
  comments: commentsFromSchema,
  video: z.object({
    path: z.string().max(200),
    width: z.int().min(1).max(10000),
    height: z.int().min(1).max(10000),
    video: z.string().max(200),
    seconds: z.int().min(1).max(LIMITS.reel),
  }),
});
export const editSchema = z.object({
  id: z.uuid(),
  body: z.string().trim().max(LIMITS.post, "5 000 caractères maximum."),
  visibility: visibilitySchema,
  comments: commentsFromSchema,
  /** Liste complète des photos ; « null » : elles ne changent pas. */
  media: postMediaSchema.nullable(),
});
export const voiceCommentSchema = z.object({
  post_id: z.uuid(),
  parent_id: z.uuid().nullable(),
  media_path: z.string().max(200),
  media_seconds: z.int().min(1).max(LIMITS.voiceComment),
});
export const storySchema = z
  .object({
    body: z.string().trim().max(LIMITS.story, "300 caractères maximum."),
    visibility: z.enum(["public", "followers"]),
    color: z.enum(["gold", "emerald", "sapphire", "ruby", "amethyst", "amber", "turquoise"]),
    media: z.object({ path: z.string().max(200), width: z.int().min(1).max(10000), height: z.int().min(1).max(10000) }).nullable(),
  })
  .refine((s) => s.body || s.media, "Écrivez quelque chose ou choisissez une photo.");
/** Réglages modifiables depuis Paramètres : une clé inconnue est refusée. */
export const settingsSchema = z
  .strictObject({
    ads_by_country: z.boolean(),
    message_requests: z.boolean(),
    theme: z.enum(["clair", "sombre"]),
    text_size: z.enum(["normal", "grand", "tres-grand"]),
    high_contrast: z.boolean(),
    reduce_motion: z.boolean(),
    data_saver: z.boolean(),
    sounds: z.boolean(),
    post_visibility: visibilitySchema,
    post_comments: commentsFromSchema,
    notify_reactions: z.boolean(),
    notify_comments: z.boolean(),
    notify_follows: z.boolean(),
    notify_shares: z.boolean(),
    notify_messages: z.boolean(),
  })
  .partial();
export const commentSchema = z.object({
  post_id: z.uuid(),
  parent_id: z.uuid().nullable(),
  body: z.string().trim().min(1, "Écrivez votre commentaire.").max(LIMITS.comment, "2 000 caractères maximum."),
});
export const messageSchema = z
  .object({
    /** Un membre, ou un groupe si « group » est vrai. */
    to: z.uuid(),
    group: z.boolean().default(false),
    body: z.string().trim().max(LIMITS.message, "2 000 caractères maximum."),
    media: z
      .union([
        z.strictObject({ path: z.string().max(200), width: z.int().min(1).max(10000), height: z.int().min(1).max(10000) }),
        z.strictObject({ path: z.string().max(200), seconds: z.int().min(1).max(LIMITS.voice) }),
      ])
      .nullable(),
  })
  .refine((m) => m.body || m.media, "Écrivez un message, ou ajoutez une photo ou votre voix.");
/** Position dans une liste, renvoyée par le navigateur. */
export const cursorSchema = z.object({ at: z.iso.datetime({ offset: true }), id: z.uuid() });

const groupName = z.string().trim().min(1, "Donnez un nom au groupe.").max(LIMITS.name, "60 caractères maximum.");
export const groupSchema = z.object({ name: groupName, people: z.array(z.uuid()).max(99, "100 membres maximum.") });
export const groupSettingsSchema = z.object({
  name: groupName,
  description: z.string().trim().max(LIMITS.bio, "300 caractères maximum."),
  admins_only: z.literal("on").optional(),
});
export const groupCodeSchema = z.string().regex(/^[0-9a-f]{32}$/);
/** Numéro tel qu'il est écrit ; « toInternational » le vérifie ensuite. */
export const phoneSchema = z.string().trim().max(30);

const codes = <T extends string>(labels: Record<T, string>) => Object.keys(labels) as [T, ...T[]];
export const pageSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2, "Donnez un nom d'au moins 2 lettres.").max(LIMITS.name, "60 caractères maximum."),
  category: z.enum(codes<PageCategory>(PAGE_CATEGORIES), "Choisissez une catégorie."),
  bio: z.string().trim().max(LIMITS.bio, "300 caractères maximum."),
  country: z.union([z.literal("").transform(() => null), country]),
  language: z.union([z.literal("").transform(() => null), language]),
  ...aboutFields,
});
export const marketCategorySchema = z.enum(codes<MarketCategory>(MARKET_CATEGORIES), "Choisissez une catégorie.");
const priceText = z
  .string()
  // Le point sépare les milliers (12.500) ; « 12.50 » est refusé plutôt que lu 1250.
  .transform((v) => v.replace(/\s/g, "").replace(/^\d{1,3}(\.\d{3})+$/, (n) => n.replaceAll(".", "")))
  .pipe(z.string().regex(/^\d{1,10}$/, "Écrivez le prix en chiffres, sans virgule. 0 = gratuit."))
  .transform(Number)
  .refine((v) => v <= 1_000_000_000, "Ce prix est trop élevé.");
const listingFields = z.object({
  title: z.string().trim().min(3, "Donnez un titre d'au moins 3 lettres.").max(LIMITS.title, "80 caractères maximum."),
  description: z.string().trim().max(LIMITS.listing, "2 000 caractères maximum."),
  price: priceText,
  currency: z.enum(codes<Currency>(CURRENCIES), "Choisissez une monnaie."),
  category: marketCategorySchema,
  condition: z.union([z.literal("").transform(() => null), z.enum(codes<Condition>(CONDITIONS))]),
  country,
  city: z.string().trim().min(2, "Indiquez la ville.").max(LIMITS.name, "60 caractères maximum."),
});
const amount = (max: number, message: string) =>
  z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{0,7}$/, message))
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || v <= max, message);
const tierFields = Object.fromEntries([1, 2, 3].flatMap((n) => [[`tier_quantity_${n}`, z.string().trim().max(14).default("")], [`tier_price_${n}`, z.string().trim().max(14).default("")]]));
/** Annonce ou produit de boutique : sans « page_id », la base ignore le stock et la vente en gros. */
export const listingSchema = listingFields
  .extend({
    page_id: z.union([z.literal("").transform(() => null), z.uuid()]).default(null),
    stock: amount(1_000_000, "Écrivez un nombre entier, ou laissez vide.").default(null),
    min_quantity: amount(100_000, "Écrivez un nombre entier.").transform((v) => v || 1).default(1),
    resale: z.literal("on").optional().transform(Boolean),
    ...tierFields,
  })
  .transform((v, ctx) => {
    const fields = v as Record<string, unknown>;
    const tiers: Tier[] = [];
    let [quantity, price] = [v.min_quantity, v.price];
    for (const n of [1, 2, 3]) {
      const [q, p] = [fields[`tier_quantity_${n}`] as string, fields[`tier_price_${n}`] as string];
      delete fields[`tier_quantity_${n}`];
      delete fields[`tier_price_${n}`];
      if (!q && !p) continue;
      const tier = { quantity: Number(q.replace(/\s/g, "") || NaN), price: priceText.safeParse(p).data ?? NaN };
      if (!(tier.quantity > quantity && tier.quantity <= 999_999 && Number.isInteger(tier.quantity) && tier.price < price && tier.price > 0)) {
        ctx.addIssue({ code: "custom", path: ["tiers"], message: `Lot ${n} : la quantité doit augmenter et le prix par pièce doit baisser.` });
        return z.NEVER;
      }
      tiers.push(tier);
      ({ quantity, price } = tier);
    }
    return { ...v, tiers };
  });
export const shopSchema = z.object({
  /** Page transformée en boutique ; vide = nouvelle boutique. */
  page: z.union([z.literal("").transform(() => null), z.uuid()]).default(null),
  name: z.string().trim().max(LIMITS.name, "60 caractères maximum.").default(""),
  bio: z.string().trim().max(LIMITS.bio, "300 caractères maximum.").default(""),
  country: z.union([z.literal("").transform(() => null), country]).default(null),
  city: z.string().trim().min(2, "Indiquez la ville.").max(LIMITS.name, "60 caractères maximum."),
  address: z.string().trim().max(160, "160 caractères maximum."),
  hours: z.string().trim().max(120, "120 caractères maximum."),
  delivery: z.string().trim().max(500, "500 caractères maximum."),
  /** Case « Visible sur Google » : absente quand elle n'est pas cochée. */
  on_web: z.literal("on").optional().transform(Boolean),
});
export const planSchema = z.enum(codes<Plan>(PLANS));
export const cartSchema = z.object({ listing: z.uuid(), quantity: z.int("Écrivez une quantité.").min(0).max(100_000, "Cette quantité est trop grande.") });
export const resellSchema = z.object({ listing: z.uuid(), price: priceText });
const delivery = z.object({
  total: z.int().min(0),
  recipient: z.string().trim().min(2, "Indiquez le nom de la personne qui reçoit.").max(80, "80 caractères maximum."),
  phone: z.string().trim().regex(/^\+?[\d\s.-]{8,20}$/, "Écrivez un numéro de téléphone."),
  address: z.string().trim().min(5, "Indiquez la ville, le quartier et un repère.").max(300, "300 caractères maximum."),
  note: z.string().trim().max(500, "500 caractères maximum."),
});
export const orderSchema = delivery.extend({ listings: z.array(z.uuid()).min(1).max(50) });
export const acceptQuoteSchema = delivery.extend({ quote: z.uuid() });
export const quoteRequestSchema = z.object({
  title: z.string().trim().min(3, "Dites en quelques mots ce que vous cherchez.").max(LIMITS.title, "80 caractères maximum."),
  description: z.string().trim().max(LIMITS.listing, "2 000 caractères maximum."),
  quantity: amount(100_000, "Écrivez un nombre entier, 100 000 au maximum.").transform((v) => v || 1),
  budget: z.union([z.string().trim().length(0).transform(() => null), priceText.refine((v) => v > 0)], "Écrivez un montant en chiffres, ou laissez vide."),
  currency: z.enum(codes<Currency>(CURRENCIES), "Choisissez une monnaie."),
  category: marketCategorySchema,
  country,
  city: z.string().trim().min(2, "Indiquez la ville.").max(LIMITS.name, "60 caractères maximum."),
});
export const quoteSchema = z.object({
  request: z.uuid(),
  price: priceText.refine((v) => v > 0, "Écrivez votre prix en chiffres."),
  message: z.string().trim().min(1, "Écrivez un court message : délai, livraison, qualité.").max(1000, "1 000 caractères maximum."),
});
export const orderUpdateSchema = z.object({ id: z.uuid(), status: z.enum(["accepted", "refused", "shipped", "cancelled", "delivered"]), answer: z.string().trim().max(300, "300 caractères maximum.") });
export const listingMediaSchema = z
  .array(z.object({ path: z.string().max(200), width: z.int().min(1).max(10000), height: z.int().min(1).max(10000) }))
  .min(1)
  .max(LIMITS.images);
export const contactSchema = z.object({
  listing: z.uuid(),
  body: z.string().trim().min(1, "Écrivez votre message.").max(LIMITS.contact, "500 caractères maximum."),
});
export const reviewSchema = z.object({
  seller: z.uuid(),
  rating: z.int("Choisissez une note.").min(1, "Choisissez une note.").max(5),
  received: z.boolean(),
  body: z.string().trim().max(LIMITS.review, "1 000 caractères maximum."),
});
export const replySchema = z.object({
  id: z.uuid(),
  body: z.string().trim().min(1, "Écrivez votre réponse.").max(LIMITS.review, "1 000 caractères maximum."),
});

/** Code du lien de parrainage ; tout autre texte est ignoré. */
export const invitationSchema = z.string().regex(/^[0-9a-f]{10}$/);
export const reactionSchema = z.enum(["like", "love", "care", "fire", "bravo", "party", "laugh", "wow", "thanks", "support", "sad", "angry"]);
const reasonSchema = z.enum(Object.keys(REASONS) as [Reason, ...Reason[]]);
export const reportSchema = z.object({
  target: z.enum(["post_id", "comment_id", "profile_id", "message_id", "listing_id", "review_id", "story_id", "page_id", "request_id"]),
  id: z.uuid(),
  reason: reasonSchema,
});
export const moderationSchema = z.object({
  kind: z.enum(["post", "comment", "profile", "message", "listing", "review", "story", "page", "request"]),
  id: z.uuid(),
  action: z.enum(["dismiss", "remove", "restore", "suspend", "unsuspend"]),
  reason: reasonSchema.nullable(),
  days: z.int().min(1).max(365).nullable(),
});

export const verificationSchema = z.object({
  category: z.enum(["person", "creator", "business"]),
  evidence: z.string().trim().min(20, "Donnez au moins une adresse et une courte explication.").max(1000, "1 000 caractères maximum."),
});
export const sponsorshipSchema = z.object({
  post_id: z.uuid(),
  country: z.union([z.literal(""), country]),
  days: z.coerce.number().int().min(1).max(30),
  free: z.literal("on").optional(),
});
/** Numéro du Burkina, avec ou sans 226 ; vide accepté. */
const localPhone = z
  .string()
  .transform((v) => v.replace(/[\s.-]/g, "").replace(/^(\+|00)?226(?=\d{8}$)/, ""))
  .pipe(z.string().regex(/^(\d{8})?$/, "Écrivez les 8 chiffres du numéro."));
const payerName = (missing: string) => z.string().trim().min(1, missing).max(60, "60 caractères maximum.");
export const adPaymentSchema = z.object({
  id: z.uuid(),
  operator: z.enum(["orange", "moov", "wave"]),
  first_name: payerName("Écrivez votre prénom."),
  last_name: payerName("Écrivez votre nom."),
  phone: localPhone.refine((v) => v, "Écrivez le numéro utilisé pour payer."),
  proof: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg)$/, "Ajoutez la capture d'écran du paiement."),
  reference: z
    .string()
    .transform((v) => v.replace(/\s/g, "").toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9.-]{6,40}$/, "Recopiez le numéro de transaction du SMS : lettres, chiffres et points.")),
});

const price = z
  .string()
  .transform((v) => v.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d*$/, "Des chiffres seulement."))
  .refine((v) => !v || (Number(v) >= 100 && Number(v) <= 1_000_000), "Entre 100 et 1 000 000 FCFA.");
const ussd = z
  .string()
  .transform((v) => v.replace(/\s/g, "").toUpperCase())
  .pipe(z.string().regex(/^\*[0-9]{3}(\*([0-9]{1,10}|NUMERO|MONTANT))*#$/, "Le code commence par * et finit par #. Exemple : *144*2*1*NUMERO*MONTANT#"));
export const paymentSettingsSchema = z
  .object({
    enabled: z.literal("on").optional(),
    holder: z.string().trim().max(80),
    orange: localPhone,
    moov: localPhone,
    wave: localPhone,
    orange_code: ussd,
    moov_code: ussd,
    badge: price,
    shop_month: price,
    shop_year: price,
    price_1: price,
    price_3: price,
    price_7: price,
    price_14: price,
    price_30: price,
  })
  .superRefine((v, ctx) => {
    if (Boolean(v.shop_month) !== Boolean(v.shop_year)) ctx.addIssue({ code: "custom", path: [v.shop_month ? "shop_year" : "shop_month"], message: "Indiquez les deux prix, ou aucun." });
    if (!v.enabled && !v.badge && !v.shop_month) return;
    const need = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!v.holder) need("holder", "Indiquez le nom du titulaire.");
    if (!v.orange && !v.moov && !v.wave) need("orange", "Indiquez au moins un numéro.");
    if (v.enabled) for (const key of ["price_1", "price_3", "price_7", "price_14", "price_30"] as const) if (!v[key]) need(key, "Indiquez un prix.");
  });
export const pushSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  p256dh: z.string().transform((v) => v.replace(/=+$/, "")),
  auth: z.string().transform((v) => v.replace(/=+$/, "")),
  welcome: z.boolean(),
});
/** Derniers échanges avec l'assistant, terminés par la question du membre. */
export const assistantSchema = z
  .array(
    z.discriminatedUnion("role", [
      z.object({ role: z.literal("user"), content: z.string().trim().min(1).max(500) }),
      z.object({ role: z.literal("assistant"), content: z.string().trim().min(1).max(10_000) }),
    ]),
  )
  .max(7)
  .refine((list) => list.length % 2 === 1 && list.every((m, i) => m.role === (i % 2 ? "assistant" : "user")));
export const requestDecisionSchema = z.object({
  target: z.enum(["verification", "ad", "badge", "payment", "refund"]),
  id: z.uuid(),
  action: z.enum(["approve", "refuse", "stop"]),
  note: z.string().trim().max(300),
});

/** Première erreur de chaque champ, prête à afficher sous le champ. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0] ?? "form")] ??= issue.message;
  return out;
}

/** N'accepte qu'un chemin interne, pour empêcher une redirection vers un autre site. */
export function safePath(value: unknown, fallback = "/fil"): string {
  return typeof value === "string" && /^\/[a-z0-9]/i.test(value) && !value.includes("\\") ? value : fallback;
}
