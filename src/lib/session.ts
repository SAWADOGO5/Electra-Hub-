import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

/** Colonnes du profil ; « search_text » est interne, on ne la charge jamais. */
export const PROFILE_COLUMNS =
  "id,username,display_name,bio,avatar_path,cover_path,country,language,is_private,account_type,is_verified,followers_count,following_count,posts_count,created_at";

/** Identité vérifiée cryptographiquement. Mémorisée le temps d'une requête. */
export const getUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
});

/** Membre connecté avec un profil complet, sinon redirection. */
export const requireMember = cache(async (): Promise<Profile> => {
  const id = await getUserId();
  if (!id) redirect("/connexion");
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error("Profil indisponible");
  if (!data?.username) redirect("/bienvenue");
  return data as Profile;
});
