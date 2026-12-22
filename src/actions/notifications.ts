"use server";

import { revalidatePath } from "next/cache";
import { countFollowRequests, countNotifications } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

/** Pastilles de la navigation, relues de temps en temps par le téléphone. */
export async function getBadges(): Promise<{ requests: number; unread: number }> {
  const me = await requireMember();
  const [requests, unread] = await Promise.all([countFollowRequests(me.id), countNotifications(me.id)]);
  return { requests, unread };
}

export async function markNotificationsRead(): Promise<void> {
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", me.id)
    .is("read_at", null);
  // En cas d'échec, elles restent simplement « non lues ».
  if (!error) revalidatePath("/", "layout");
}
