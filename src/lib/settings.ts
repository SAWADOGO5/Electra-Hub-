import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { DISPLAY_COOKIE, encodeDisplay } from "@/lib/display";
import { createClient } from "@/lib/supabase/server";
import type { Settings } from "@/lib/types";

const COLUMNS =
  "ads_by_country,message_requests,anonymous_messages,theme,text_size,high_contrast,reduce_motion,data_saver,sounds,post_visibility,post_comments,notify_reactions,notify_comments,notify_follows,notify_shares,notify_messages";

/** Réglages du membre, lus une seule fois par page. */
export const getSettings = cache(async (me: string): Promise<Settings> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profile_private").select(COLUMNS).eq("user_id", me).single();
  if (error) throw new Error("Réglages indisponibles");
  return data as Settings;
});

/** Recopie l'affichage choisi sur cet appareil. À appeler dans une action (connexion, changement de réglage). */
export async function rememberDisplay(me: string): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.from("profile_private").select("theme,text_size,high_contrast,reduce_motion").eq("user_id", me).maybeSingle();
  if (!data) return; // profil pas encore complété
  (await cookies()).set(DISPLAY_COOKIE, encodeDisplay(data as Settings), {
    maxAge: 31_536_000,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}
