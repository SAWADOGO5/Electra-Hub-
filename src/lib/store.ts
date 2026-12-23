import "server-only";
import { cookies } from "next/headers";
import { STORE_COOKIE } from "@/lib/env";

/**
 * Vrai dans l'application Play Store, qui s'ouvre sur « /?app=play » (voir src/proxy.ts).
 * Google impose son propre paiement aux achats numériques : aucun prix ni paiement n'y est montré.
 */
export async function isStoreApp(): Promise<boolean> {
  return (await cookies()).get(STORE_COOKIE)?.value === "play";
}
