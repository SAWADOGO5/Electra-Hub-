"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { requireMember } from "@/lib/session";
import { isStoreApp } from "@/lib/store";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { cartSchema, fieldErrors, orderSchema, orderUpdateSchema, planSchema, resellSchema, shopSchema } from "@/lib/validation";

const refused: ActionState = { ok: false, message: friendlyError(null) };
const STORE_REFUSAL: ActionState = { ok: false, message: "Cette action n'est pas disponible dans cette version de l'application." };

async function call(name: string, args: Record<string, unknown>): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args);
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Ouvre ma boutique : sur une page que j'ai déjà, ou sur une nouvelle. */
export async function openShop(_: ActionState, form: FormData): Promise<ActionState> {
  await requireMember();
  if (await isStoreApp()) return STORE_REFUSAL;
  const parsed = shopSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const { page, ...shop } = parsed.data;
  if (!page && shop.name.length < 2) return { ok: false, fields: { name: "Donnez un nom d'au moins 2 lettres." } };
  const result = await call("open_shop", { p_page: page, p_shop: shop });
  if (!result.ok) return result;
  redirect("/marche/boutique");
}

/** Ville, adresse, horaires et livraison. Le nom et la présentation se changent sur la page. */
export async function saveShop(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireMember();
  const parsed = shopSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const { city, address, hours, delivery } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("pages").update({ city, address, hours, delivery }).eq("owner_id", me.id).eq("is_shop", true).select("id");
  if (error) return { ok: false, message: friendlyError(error) };
  if (!data.length) return { ok: false, message: friendlyError({ message: "page_gone" }) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Boutique enregistrée." };
}

export async function choosePlan(plan: unknown): Promise<ActionState> {
  await requireMember();
  if (await isStoreApp()) return STORE_REFUSAL;
  const parsed = planSchema.safeParse(plan);
  return parsed.success ? call("request_shop_plan", { p_plan: parsed.data }) : refused;
}

/** Quantité zéro : retire du panier. */
export async function setCart(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = cartSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? friendlyError(null) };
  return call("set_cart", { p_listing: parsed.data.listing, p_quantity: parsed.data.quantity });
}

export async function placeOrder(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Vérifiez les informations signalées.", fields: fieldErrors(parsed.error) };
  const { listings, total, recipient, phone, address, note } = parsed.data;
  const result = await call("place_order", { p_listings: listings, p_total: total, p_recipient: recipient, p_phone: phone, p_address: address, p_note: note });
  if (!result.ok) return result;
  redirect("/marche/commandes");
}

export async function updateOrder(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = orderUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? friendlyError(null) };
  return call("update_order", { p_id: parsed.data.id, p_status: parsed.data.status, p_answer: parsed.data.answer });
}

/** Envoie la commande d'un client au fournisseur, qui expédie. */
export async function forwardOrder(id: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = z.uuid().safeParse(id);
  return parsed.success ? call("forward_order", { p_id: parsed.data }) : refused;
}

/** Reprend le produit d'un fournisseur dans ma boutique, à mon prix. */
export async function resellListing(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = resellSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? friendlyError(null) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("resell_listing", { p_source: parsed.data.listing, p_price: parsed.data.price });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  redirect(`/marche/${data as string}`);
}
