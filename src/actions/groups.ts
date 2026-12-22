"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { getGroupMessages } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, Cursor, Message } from "@/lib/types";
import { cursorSchema, fieldErrors, groupCodeSchema, groupSchema, groupSettingsSchema } from "@/lib/validation";

const id = z.uuid();
const bad = (): ActionState => ({ ok: false, message: friendlyError(null) });

/** Exécute une fonction de la base, qui vérifie le rôle dans le groupe. */
async function run(name: string, args: Record<string, unknown>, done?: string): Promise<ActionState> {
  await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args);
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true, ...(done && { message: done }) };
}

export async function createGroup(input: { name: string; people: string[] }): Promise<ActionState> {
  await requireMember();
  const parsed = groupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_group", { p_name: parsed.data.name, p_users: parsed.data.people });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  redirect(`/groupes/${data as string}`);
}

export async function updateGroup(groupId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = groupSettingsSchema.safeParse(Object.fromEntries(form));
  if (!id.safeParse(groupId).success) return bad();
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const { name, description, admins_only } = parsed.data;
  return run("update_group", { p_id: groupId, p_name: name, p_description: description, p_admins_only: admins_only === "on" }, "Groupe enregistré.");
}

export async function setGroupPhoto(groupId: string, path: string): Promise<ActionState> {
  const me = await requireMember();
  if (!id.safeParse(groupId).success || typeof path !== "string" || !path.startsWith(`${me.id}/`)) return bad();
  const supabase = await createClient();
  const { data: old, error } = await supabase.rpc("set_group_photo", { p_id: groupId, p_path: path });
  if (error) return { ok: false, message: friendlyError(error) };
  if (typeof old === "string" && old.startsWith(`${me.id}/`)) await supabase.storage.from("profile-images").remove([old]);
  revalidatePath("/", "layout");
  return { ok: true, message: "Photo mise à jour." };
}

export async function addToGroup(groupId: string, people: string[]): Promise<ActionState> {
  if (!id.safeParse(groupId).success || !z.array(id).min(1).max(99).safeParse(people).success) return bad();
  return run("add_group_members", { p_id: groupId, p_users: people }, people.length > 1 ? "Personnes ajoutées." : "Personne ajoutée.");
}

export async function setGroupAdmin(groupId: string, personId: string, admin: boolean): Promise<ActionState> {
  if (!id.safeParse(groupId).success || !id.safeParse(personId).success) return bad();
  return run("set_group_admin", { p_id: groupId, p_user: personId, p_admin: admin === true });
}

export async function removeFromGroup(groupId: string, personId: string): Promise<ActionState> {
  if (!id.safeParse(groupId).success || !id.safeParse(personId).success) return bad();
  return run("remove_group_member", { p_id: groupId, p_user: personId });
}

export async function leaveGroup(groupId: string): Promise<ActionState> {
  const me = await requireMember();
  const result = await removeFromGroup(groupId, me.id);
  if (!result.ok) return result;
  redirect("/messages");
}

export async function muteGroup(groupId: string, muted: boolean): Promise<ActionState> {
  if (!id.safeParse(groupId).success) return bad();
  return run("mute_group", { p_id: groupId, p_muted: muted === true });
}

export async function setGroupLink(groupId: string, on: boolean): Promise<ActionState> {
  if (!id.safeParse(groupId).success) return bad();
  return run("set_group_link", { p_id: groupId, p_on: on === true });
}

export async function joinGroup(code: string): Promise<ActionState> {
  await requireMember();
  if (!groupCodeSchema.safeParse(code).success) return bad();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_group", { p_code: code });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  redirect(`/groupes/${data as string}`);
}

export async function loadOlderGroupMessages(groupId: string, before: Cursor): Promise<Message[]> {
  await requireMember();
  return getGroupMessages(id.parse(groupId), cursorSchema.parse(before));
}
