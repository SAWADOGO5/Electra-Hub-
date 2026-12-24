"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, PostStats } from "@/lib/types";
import { anonymousSchema } from "@/lib/validation";

export async function sendAnonymous(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = anonymousSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_anonymous", { p_post: parsed.data.post_id, p_body: parsed.data.body });
  return error ? { ok: false, message: friendlyError(error) } : { ok: true };
}

export async function deleteAnonymous(id: string): Promise<ActionState> {
  const me = await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { error } = await supabase.from("anonymous_messages").delete().eq("id", id).eq("recipient_id", me.id);
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/anonymes");
  return { ok: true };
}

/** Bloque l'expéditeur d'un message anonyme sans révéler son nom. */
export async function blockAnonymous(id: string): Promise<ActionState> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  const { error } = await (await createClient()).rpc("block_anonymous", { p_id: id });
  if (error) return { ok: false, message: friendlyError(error) };
  return { ok: true, message: "Cette personne ne pourra plus vous envoyer de message anonyme." };
}

/** Réservé à l'auteur : la base ne renvoie rien aux autres. */
export async function loadPostStats(id: string): Promise<PostStats | null> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return null;
  const { data } = await (await createClient()).rpc("post_stats", { p_id: id });
  return data as PostStats | null;
}
