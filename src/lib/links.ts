import { OWN_ORIGINS } from "@/lib/env";

const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "cutt.ly", "rb.gy", "shorturl.at", "ow.ly", "tiny.cc", "s.id", "rebrand.ly"];

/** Adresse web lisible, sinon null (javascript:, data:… sont refusés). */
export function parseLink(value: unknown): URL | null {
  if (typeof value !== "string" || value.length > 2000 || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === "https:" || url.protocol === "http:" ? url : null;
}

/** Lien écrit par un membre : toujours par la page d'alerte, qui renvoie aussitôt vers VELORA si c'est un lien VELORA. */
export const linkThrough = (value: string) => `/lien?vers=${encodeURIComponent(value)}`;
export const isOwnLink = (url: URL) => OWN_ORIGINS.includes(url.origin);

/** Signes fréquents des faux sites. Une liste vide ne veut pas dire « sûr ». */
export function linkWarnings(url: URL): string[] {
  const host = url.hostname;
  return [
    host.includes("velora") && !OWN_ORIGINS.some((own) => new URL(own).hostname === host) && "Ce site utilise le nom VELORA, mais ce n'est pas VELORA.",
    url.username && "L'adresse contient un « @ » qui cache le vrai site.",
    /^(\d+\.){3}\d+$|^\[/.test(host) && "L'adresse est une suite de chiffres au lieu d'un nom.",
    host.includes("xn--") && "Le nom contient des lettres spéciales qui peuvent imiter un site connu.",
    SHORTENERS.includes(host.replace(/^www\./, "")) && "C'est un lien raccourci : il ne montre pas le vrai site.",
    url.protocol === "http:" && "La connexion à ce site n'est pas protégée.",
  ].filter((w): w is string => Boolean(w));
}
