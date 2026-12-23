import "server-only";
import { createHash } from "node:crypto";

/**
 * Le mot de passe figure-t-il dans les listes volées connues (Have I Been Pwned) ?
 * Seuls les 5 premiers caractères de son empreinte partent : ni le mot de passe ni
 * l'adresse e-mail. En cas de panne de ce service, l'inscription continue.
 */
export async function isBreached(password: string): Promise<boolean> {
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  try {
    const response = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(2_500),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.text()).split("\n").some((line) => {
      const [suffix, count] = line.trim().split(":");
      return suffix === hash.slice(5) && Number(count) > 0;
    });
  } catch (cause) {
    console.warn("Contrôle des mots de passe volés indisponible", cause instanceof Error ? cause.name : "");
    return false;
  }
}
