import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * Client Supabase côté serveur. Il agit au nom du membre connecté : toutes les
 * requêtes restent soumises aux règles RLS de la base.
 */
export async function createClient() {
  const store = await cookies();
  // Le vrai navigateur du membre, pour la liste « Appareils connectés ».
  const agent = (await headers()).get("user-agent");
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    global: { headers: agent ? { "User-Agent": agent } : {} },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (items) => {
        try {
          items.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Pendant l'affichage d'une page, les cookies sont en lecture seule :
          // c'est src/proxy.ts qui renouvelle la session.
        }
      },
    },
  });
}
