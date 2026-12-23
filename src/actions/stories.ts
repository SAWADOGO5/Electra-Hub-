"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { getStoryViewers } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, Person } from "@/lib/types";
import { storySchema } from "@/lib/validation";

export async function createStory(input: unknown): Promise<ActionState> {
  const me = await requireMember();
  const parsed = storySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const { body, visibility, color, media } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_story", { p_body: body, p_visibility: visibility, p_color: media ? null : color, p_media: media });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/fil");
  redirect(`/stories/${me.username}`);
}

export async function deleteStory(id: string): Promise<ActionState> {
  const me = await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { data, error } = await supabase.from("stories").delete().eq("id", id).eq("author_id", me.id).select("media_path");
  if (error || !data.length) return { ok: false, message: friendlyError(error) };
  const path = data[0]!.media_path as string | null;
  if (path) await supabase.storage.from("post-media").remove([path]);
  revalidatePath("/fil");
  return { ok: true };
}

/** L'auteur sait ensuite que vous l'avez vue. */
export async function seeStory(id: string): Promise<void> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return;
  await (await createClient()).rpc("see_story", { p_id: id });
}

export async function loadStoryViewers(id: string): Promise<Person[]> {
  await requireMember();
  return getStoryViewers(z.uuid().parse(id));
}
