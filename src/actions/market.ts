"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { contactSchema, fieldErrors, listingMediaSchema, listingSchema, replySchema, reviewSchema } from "@/lib/validation";

const failed = (error: Parameters<typeof friendlyError>[0]): ActionState => ({ ok: false, message: friendlyError(error) });
const isId = (id: unknown): id is string => z.uuid().safeParse(id).success;

/** Nouvelle annonce si « id » est vide ; sinon, modification du texte et du prix. */
export async function saveListing(id: string | null, form: FormData, photos: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = listingSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Vérifiez les informations signalées.", fields: fieldErrors(parsed.error) };
  const media = listingMediaSchema.safeParse(photos);
  if (id === null ? !media.success : !isId(id)) return { ok: false, message: "Ajoutez de une à quatre photos." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_listing", { p_id: id, p_listing: parsed.data, p_media: id ? [] : media.data });
  if (error) return failed(error);
  revalidatePath("/marche", "layout");
  redirect(`/marche/${data as string}`);
}

export async function setSold(id: string, sold: boolean): Promise<ActionState> {
  await requireMember();
  if (!isId(id)) return failed(null);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_listing_sold", { p_id: id, p_sold: sold });
  if (error) return failed(error);
  revalidatePath("/marche", "layout");
  return { ok: true };
}

export async function deleteListing(id: string): Promise<ActionState> {
  const me = await requireMember();
  if (!isId(id)) return failed(null);
  const supabase = await createClient();
  const { data: media } = await supabase.from("listing_media").select("path").eq("listing_id", id);
  const { data, error } = await supabase.from("listings").delete().eq("id", id).eq("seller_id", me.id).select("id");
  if (error || !data.length) return failed(error);
  // Les photos d'un produit repris appartiennent au fournisseur.
  const files = (media ?? []).map((m) => m.path as string).filter((path) => path.startsWith(`${me.id}/`));
  if (files.length) await supabase.storage.from("post-media").remove(files);
  revalidatePath("/marche", "layout");
  redirect("/marche/mes-annonces");
}

/** Envoie le premier message, puis ouvre la conversation. */
export async function contactSeller(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? friendlyError(null) };
  const { listing, body } = parsed.data;
  const supabase = await createClient();
  const { data: row } = await supabase.from("listings").select("seller:profiles!listings_seller_id_fkey(username)").eq("id", listing).maybeSingle();
  const username = (row as unknown as { seller: { username: string } | null } | null)?.seller?.username;
  if (!username) return failed({ message: "content_gone" });
  const { error } = await supabase.rpc("contact_seller", { p_listing: listing, p_body: body });
  if (error) return failed(error);
  revalidatePath("/", "layout");
  redirect(`/messages/${username}`);
}

export async function saveReview(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? friendlyError(null) };
  const { seller, rating, received, body } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_review", { p_seller: seller, p_rating: rating, p_received: received, p_body: body });
  if (error) return failed(error);
  revalidatePath("/marche", "layout");
  return { ok: true };
}

export async function deleteReview(id: string): Promise<ActionState> {
  await requireMember();
  if (!isId(id)) return failed(null);
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_review", { p_id: id });
  if (error) return failed(error);
  revalidatePath("/marche", "layout");
  return { ok: true };
}

export async function replyReview(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = replySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? friendlyError(null) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reply_review", { p_id: parsed.data.id, p_reply: parsed.data.body });
  if (error) return failed(error);
  revalidatePath("/marche", "layout");
  return { ok: true };
}
