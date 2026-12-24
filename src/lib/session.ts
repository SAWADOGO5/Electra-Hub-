import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Account, Profile, Suspension } from "@/lib/types";

/** Colonnes du profil ; « search_text » est interne, on ne la charge jamais. */
export const PROFILE_COLUMNS =
  "id,username,display_name,bio,avatar_path,cover_path,country,language,skills,services,links,is_private,account_type,is_verified,followers_count,following_count,posts_count,created_at";

/** Identité vérifiée cryptographiquement. Mémorisée le temps d'une requête. */
export const getUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
});

/** Compte connecté avec un profil complet, sinon null. Pour les pages ouvertes aux visiteurs. */
export const getAccount = cache(async (): Promise<Account | null> => {
  const id = await getUserId();
  if (!id) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles")
    .select(`${PROFILE_COLUMNS},user_roles(role),suspensions(reason,until)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Profil indisponible");
  if (!data?.username) return null;
  const { user_roles, suspensions, ...profile } = data as unknown as Profile & {
    user_roles: { role: "moderator" | "admin" }[];
    suspensions: Suspension | null;
  };
  const active = suspensions && (!suspensions.until || new Date(suspensions.until) > new Date());
  return {
    ...profile,
    role: user_roles.some((r) => r.role === "admin") ? "admin" : (user_roles[0]?.role ?? null),
    suspension: active ? suspensions : null,
  };
});

/** Compte connecté avec un profil complet, même suspendu. Réservé à /suspendu et /export. */
export async function requireAccount(): Promise<Account> {
  return (await getAccount()) ?? redirect((await getUserId()) ? "/bienvenue" : "/connexion");
}

/** Membre connecté, profil complet et non suspendu, sinon redirection. */
export async function requireMember(): Promise<Account> {
  const account = await requireAccount();
  if (account.suspension) redirect("/suspendu");
  return account;
}
