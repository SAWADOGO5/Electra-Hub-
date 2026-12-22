"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { getMessages } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, Cursor, Message } from "@/lib/types";
import { cursorSchema, messageSchema } from "@/lib/validation";

type Sent = ActionState & { sent?: Message & { conversation_id: string | null } };

/** La base vérifie que le membre a le droit d'écrire à cette personne ou dans ce groupe. */
export async function sendMessage(input: unknown): Promise<Sent> {
  await requireMember();
  const parsed = messageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const { to, group, body, media } = parsed.data;
  const supabase = await createClient();
  const { data, error } = group
    ? await supabase.rpc("send_group_message", { p_group: to, p_body: body, p_media: media })
    : await supabase.rpc("send_message", { p_to: to, p_body: body, p_media: media });
  if (error) return { ok: false, message: friendlyError(error) };
  return { ok: true, sent: data };
}

export async function answerMessageRequest(id: string, accept: boolean): Promise<ActionState> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("answer_message_request", { p_id: id, p_accept: accept === true });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteMessage(id: string): Promise<ActionState> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { data: file, error } = await supabase.rpc("delete_message", { p_id: id });
  if (error) return { ok: false, message: friendlyError(error) };
  if (file) await supabase.storage.from("message-media").remove([file as string]);
  return { ok: true };
}

export async function loadOlderMessages(conversationId: string, before: Cursor): Promise<Message[]> {
  await requireMember();
  return getMessages(z.uuid().parse(conversationId), cursorSchema.parse(before));
}
