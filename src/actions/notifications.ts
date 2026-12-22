"use server";

import { revalidatePath } from "next/cache";
import { countFollowRequests, countNotifications, countUnreadConversations } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, Badges } from "@/lib/types";
import { pushSchema } from "@/lib/validation";

/** Pastilles de la navigation, relues de temps en temps par le téléphone. */
export async function getBadges(): Promise<Badges> {
  const me = await requireMember();
  const [requests, unread, messages] = await Promise.all([countFollowRequests(me.id), countNotifications(me.id), countUnreadConversations()]);
  return { requests, unread, messages };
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

/** Clé publique d'envoi, ou null si le service n'est pas en place. */
export async function getPushKey(): Promise<string | null> {
  await requireMember();
  const supabase = await createClient();
  const { data } = await supabase.rpc("push_public_key");
  return data as string | null;
}

export async function savePush(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = pushSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Ce navigateur n'est pas pris en charge pour les notifications." };
  const { endpoint, p256dh, auth, welcome } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_push_subscription", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_welcome: welcome });
  return error ? { ok: false, message: friendlyError(error) } : { ok: true };
}

export async function removePush(endpoint: string): Promise<void> {
  // Sans adresse valable, la base retirerait tous les appareils.
  if (typeof endpoint !== "string" || !endpoint) return;
  const supabase = await createClient();
  await supabase.rpc("remove_push_subscription", { p_endpoint: endpoint });
}
