import { z } from "zod";
import { REASONS, type Reason } from "@/lib/moderation";
import { COUNTRY_CODES, LANGUAGES } from "@/lib/locale";

export const LIMITS = { post: 5000, comment: 2000, bio: 300, name: 60, images: 4, password: 10 } as const;

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Adresse e-mail invalide."));
export const passwordSchema = z
  .string()
  .min(LIMITS.password, `Au moins ${LIMITS.password} caractères.`)
  .max(72, "72 caractères maximum.");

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
    .refine((v) => ageOn(v) >= 13, "Il faut avoir au moins 13 ans pour rejoindre VELORA."),
  country,
  language,
});
export const profileSchema = z.object({
  username: usernameSchema,
  display_name: displayName,
  bio: z.string().trim().max(LIMITS.bio, "300 caractères maximum."),
  country,
  language,
});
export const postSchema = z
  .object({
    body: z.string().trim().max(LIMITS.post, "5 000 caractères maximum."),
    visibility: z.enum(["public", "followers", "private"]),
    media: z
      .array(
        z.object({
          path: z.string().max(200),
          width: z.int().min(1).max(10000),
          height: z.int().min(1).max(10000),
          alt: z.string().trim().max(300),
        }),
      )
      .max(LIMITS.images, "4 photos maximum."),
  })
  .refine((p) => p.body || p.media.length, "Écrivez quelque chose ou ajoutez une photo.");
export const commentSchema = z.object({
  post_id: z.uuid(),
  parent_id: z.uuid().nullable(),
  body: z.string().trim().min(1, "Écrivez votre commentaire.").max(LIMITS.comment, "2 000 caractères maximum."),
});
export const reactionSchema = z.enum(["like", "love", "care", "fire", "bravo", "party", "laugh", "wow", "thanks", "support", "sad", "angry"]);
const reasonSchema = z.enum(Object.keys(REASONS) as [Reason, ...Reason[]]);
export const reportSchema = z.object({
  target: z.enum(["post_id", "comment_id", "profile_id"]),
  id: z.uuid(),
  reason: reasonSchema,
});
export const moderationSchema = z.object({
  kind: z.enum(["post", "comment", "profile"]),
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
});
export const requestDecisionSchema = z.object({
  target: z.enum(["verification", "ad", "badge"]),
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
