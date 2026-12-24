"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { getPosts, type FeedSource, type Page } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, CommentsFrom, Cursor, Post, ReactionType } from "@/lib/types";
import { commentSchema, editSchema, postSchema, reactionSchema, reelSchema, voiceCommentSchema } from "@/lib/validation";

export async function createPost(input: unknown): Promise<ActionState & { id?: string }> {
  await requireMember();
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_post", {
    p_body: parsed.data.body,
    p_visibility: parsed.data.visibility,
    p_media: parsed.data.media,
    p_comments: parsed.data.comments,
    p_shared: parsed.data.shared,
    p_link: parsed.data.link,
    p_page: parsed.data.page,
  });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true, id: data as string };
}

/** Un réel est une publication : l'image est l'aperçu de la vidéo. */
export async function createReel(input: unknown): Promise<ActionState & { id?: string }> {
  await requireMember();
  const parsed = reelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const { body, visibility, comments, video, page } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_post", { p_body: body, p_visibility: visibility, p_comments: comments, p_media: [video], p_page: page });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true, id: data as string };
}

export async function editPost(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const { id, body, visibility, comments, media } = parsed.data;
  const supabase = await createClient();
  const { data: unused, error } = await supabase.rpc("edit_post", { p_id: id, p_body: body, p_visibility: visibility, p_comments: comments, p_media: media });
  if (error) return { ok: false, message: friendlyError(error) };
  // Les photos retirées sont vraiment effacées.
  if (unused?.length) await supabase.storage.from("post-media").remove(unused as string[]);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setCommentsFrom(id: string, from: CommentsFrom): Promise<ActionState> {
  const me = await requireMember();
  const parsed = editSchema.pick({ id: true, comments: true }).safeParse({ id, comments: from });
  if (!parsed.success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { data, error } = await supabase.from("posts").update({ comments_from: parsed.data.comments }).eq("id", id).eq("author_id", me.id).select("id");
  if (error || !data.length) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Une seule publication épinglée : la nouvelle remplace l'ancienne. */
export async function pinPost(id: string, pinned: boolean): Promise<ActionState> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("pin_post", { p_id: id, p_pinned: pinned === true });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function trashPost(id: string, trashed: boolean): Promise<ActionState> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("trash_post", { p_id: id, p_trashed: trashed === true });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Suppression définitive, depuis la corbeille. */
export async function deletePost(id: string): Promise<ActionState> {
  const me = await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { data: media } = await supabase.from("post_media").select("path,video_path").eq("post_id", id);
  const { data, error } = await supabase.from("posts").delete().eq("id", id).eq("author_id", me.id).not("trashed_at", "is", null).select("id");
  if (error || !data.length) return { ok: false, message: friendlyError(error) };
  if (media?.length) await supabase.storage.from("post-media").remove(media.map((m) => m.path as string));
  const videos = (media ?? []).flatMap((m) => (m.video_path ? [m.video_path as string] : []));
  if (videos.length) await supabase.storage.from("post-videos").remove(videos);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** « null » retire la réaction. */
export async function react(postId: string, type: ReactionType | null): Promise<ActionState> {
  const me = await requireMember();
  if (!z.uuid().safeParse(postId).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const mine = { post_id: postId, user_id: me.id };
  if (type === null) {
    const { error } = await supabase.from("reactions").delete().match(mine);
    return error ? { ok: false, message: friendlyError(error) } : { ok: true };
  }
  const parsed = reactionSchema.safeParse(type);
  if (!parsed.success) return { ok: false, message: friendlyError(null) };
  // Changer une réaction existante, sinon en créer une.
  const updated = await supabase.from("reactions").update({ type: parsed.data }).match(mine).select("type");
  if (updated.error) return { ok: false, message: friendlyError(updated.error) };
  if (updated.data.length) return { ok: true };
  const { error } = await supabase.from("reactions").insert({ ...mine, type: parsed.data });
  return error ? { ok: false, message: friendlyError(error) } : { ok: true };
}

export async function savePost(postId: string, saved: boolean): Promise<ActionState> {
  const me = await requireMember();
  if (!z.uuid().safeParse(postId).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const mine = { user_id: me.id, post_id: postId };
  const { error } = saved ? await supabase.from("saves").insert(mine) : await supabase.from("saves").delete().match(mine);
  // 23505 : déjà enregistrée (double appui), le résultat voulu est atteint.
  return error && error.code !== "23505" ? { ok: false, message: friendlyError(error) } : { ok: true };
}

export async function addComment(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireMember();
  const parsed = commentSchema.safeParse({
    post_id: form.get("post_id"),
    parent_id: form.get("parent_id") || null,
    body: form.get("body"),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const supabase = await createClient();
  const { error } = await supabase.from("comments").insert({ ...parsed.data, author_id: me.id });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath(`/publication/${parsed.data.post_id}`);
  return { ok: true };
}

/** Le fichier est déjà envoyé ; la base vérifie qu'il appartient au membre. */
export async function addVoiceComment(input: unknown): Promise<ActionState> {
  const me = await requireMember();
  const parsed = voiceCommentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { error } = await supabase.from("comments").insert({ ...parsed.data, author_id: me.id });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath(`/publication/${parsed.data.post_id}`);
  return { ok: true };
}

export async function deleteComment(id: string, postId: string): Promise<ActionState> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { data, error } = await supabase.from("comments").delete().eq("id", id).select("id,media_path");
  if (error || !data.length) return { ok: false, message: friendlyError(error) };
  // Sans effet si la voix est celle d'un autre membre : le nettoyage de la nuit s'en charge.
  const voices = data.flatMap((c) => (c.media_path ? [c.media_path as string] : []));
  if (voices.length) await supabase.storage.from("post-media").remove(voices);
  revalidatePath(`/publication/${postId}`);
  return { ok: true };
}

const mediaOnly = z.enum(["photos", "reels"]).optional();
const sourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("discover") }),
  z.object({ kind: z.literal("following") }),
  z.object({ kind: z.literal("reels") }),
  z.object({ kind: z.literal("saved") }),
  z.object({ kind: z.literal("trash") }),
  z.object({ kind: z.literal("author"), authorId: z.uuid(), only: mediaOnly }),
  z.object({ kind: z.literal("page"), pageId: z.uuid(), only: mediaOnly }),
]);
const cursorSchema = z.object({ at: z.iso.datetime({ offset: true }), id: z.uuid() });

export async function loadMorePosts(source: FeedSource, cursor: Cursor): Promise<Page<Post>> {
  await requireMember();
  return getPosts(sourceSchema.parse(source), cursorSchema.parse(cursor));
}
