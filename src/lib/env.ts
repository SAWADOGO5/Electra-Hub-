export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** Posé par l'application Play Store (voir lib/store.ts). */
export const STORE_COOKIE = "velora-app";

/** Adresse publique du site, utilisée dans les liens envoyés par e-mail. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
  "http://localhost:3000"
).replace(/\/$/, "");

/** Adresse unique indiquée à Google : les autres adresses de VELORA montrent les mêmes pages. */
export const PUBLIC_URL = "https://veloraafrica.vercel.app";

/** Toutes les adresses de VELORA : un lien partagé avec l'une ou l'autre reste dans l'application. */
export const OWN_ORIGINS = [new URL(SITE_URL).origin, PUBLIC_URL, "https://velora-khaki-three.vercel.app"];

/**
 * Clé de site Cloudflare Turnstile (« je ne suis pas un robot »). Publique par nature ;
 * la clé secrète, elle, se colle seulement dans Supabase. Vide = vérification non affichée.
 */
export const TURNSTILE_SITE_KEY = process.env.TURNSTILE_SITE_KEY ?? "";
