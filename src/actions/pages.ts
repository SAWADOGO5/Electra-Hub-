"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { fieldErrors, pageSchema } from "@/lib/validation";

const refused: ActionState = { ok: false, message: friendlyError({ message: "page_gone" }) };
const isId = (id: unknown): id is string => z.uuid().safeParse(id).success;

/** Crée une page, ou modifie celle dont l'identifiant est donné. La base vérifie qu'elle appartient au membre. */
export async function savePage(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireMember();
  const parsed = pageSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const { id, ...values } = parsed.data;
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("pages").update(values).eq("id", id).eq("owner_id", me.id).select("id")
    : await supabase.from("pages").insert({ ...values, owner_id: me.id }).select("id");
  if (error) return { ok: false, message: friendlyError(error) };
  if (!data[0]) return refused;
  revalidatePath("/", "layout");
  if (id) return { ok: true, message: "Page enregistrée." };
  redirect(`/pages/${data[0].id}`);
}

/** Remplace la photo ou la couverture par un fichier déjà envoyé, puis efface l'ancien. */
export async function setPageImage(id: string, kind: "avatar" | "cover", path: string): Promise<ActionState> {
  const me = await requireMember();
  if (!isId(id) || (kind !== "avatar" && kind !== "cover") || typeof path !== "string") return refused;
  const supabase = await createClient();
  const { data: before } = await supabase.from("pages").select("avatar_path,cover_path").eq("id", id).eq("owner_id", me.id).maybeSingle();
  const column = kind === "avatar" ? "avatar_path" : "cover_path";
  const { data, error } = await supabase.from("pages").update({ [column]: path }).eq("id", id).eq("owner_id", me.id).select("id");
  if (error) return { ok: false, message: friendlyError(error) };
  if (!data.length) return refused;
  const old = before?.[column] as string | null | undefined;
  if (old && old !== path) await supabase.storage.from("profile-images").remove([old]);
  revalidatePath("/", "layout");
  return { ok: true, message: "Photo mise à jour." };
}

/** Efface la page, ses publications et ses abonnements. */
export async function deletePage(id: string): Promise<ActionState> {
  const me = await requireMember();
  if (!isId(id)) return refused;
  const supabase = await createClient();
  const { data, error } = await supabase.from("pages").delete().eq("id", id).eq("owner_id", me.id).select("avatar_path,cover_path");
  if (error) return { ok: false, message: friendlyError(error) };
  if (!data[0]) return refused;
  // Les photos des publications sont effacées par le nettoyage de la nuit.
  const files = [data[0].avatar_path, data[0].cover_path].filter((f): f is string => Boolean(f));
  if (files.length) await supabase.storage.from("profile-images").remove(files);
  revalidatePath("/", "layout");
  redirect("/pages");
}

export async function followPage(id: string, follow: boolean): Promise<ActionState> {
  const me = await requireMember();
  if (!isId(id)) return refused;
  const supabase = await createClient();
  const mine = { page_id: id, user_id: me.id };
  const { error } = follow ? await supabase.from("page_followers").insert(mine) : await supabase.from("page_followers").delete().match(mine);
  // 23505 : déjà abonné (double appui), le résultat voulu est atteint.
  if (error && error.code !== "23505") return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}
