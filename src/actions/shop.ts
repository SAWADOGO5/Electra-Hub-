"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { requireMember } from "@/lib/session";
import { isStoreApp } from "@/lib/store";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { acceptQuoteSchema, cartSchema, fieldErrors, orderSchema, orderUpdateSchema, planSchema, quoteRequestSchema, quoteSchema, resellSchema, shopSchema } from "@/lib/validation";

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
  const { city, address, hours, delivery, on_web } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("pages").update({ city, address, hours, delivery, on_web }).eq("owner_id", me.id).eq("is_shop", true).select("id");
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

/** Publie ce que je cherche ; les boutiques répondent avec leur prix. */
export async function requestQuote(_: ActionState, form: FormData): Promise<ActionState> {
  await requireMember();
  const parsed = quoteRequestSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_quote", { p_request: parsed.data });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  redirect(`/marche/devis/${data as string}`);
}

export async function setRequestOpen(id: unknown, open: boolean): Promise<ActionState> {
  await requireMember();
  const parsed = z.uuid().safeParse(id);
  return parsed.success ? call("set_quote_request_open", { p_id: parsed.data, p_open: open === true }) : refused;
}

/** Supprime ma demande et les devis reçus. Une commande déjà passée reste. */
export async function deleteRequest(id: unknown): Promise<ActionState> {
  const me = await requireMember();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return refused;
  const supabase = await createClient();
  const { error } = await supabase.from("quote_requests").delete().eq("id", parsed.data).eq("buyer_id", me.id);
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  redirect("/marche/devis?vue=miennes");
}

/** Envoie mon devis, ou le change. */
export async function sendQuote(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  return call("send_quote", { p_request: parsed.data.request, p_price: parsed.data.price, p_message: parsed.data.message });
}

export async function deleteQuote(id: unknown): Promise<ActionState> {
  const me = await requireMember();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return refused;
  const supabase = await createClient();
  const { error } = await supabase.from("quotes").delete().eq("id", parsed.data).eq("seller_id", me.id);
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Transforme un devis en commande : la boutique la reçoit et la confirme. */
export async function acceptQuote(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = acceptQuoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Vérifiez les informations signalées.", fields: fieldErrors(parsed.error) };
  const { quote, total, recipient, phone, address, note } = parsed.data;
  const result = await call("accept_quote", { p_quote: quote, p_total: total, p_recipient: recipient, p_phone: phone, p_address: address, p_note: note });
  if (!result.ok) return result;
  redirect("/marche/commandes");
}

export async function saveListing(id: string, saved: boolean): Promise<ActionState> {
  const me = await requireMember();
  if (!z.uuid().safeParse(id).success) return refused;
  const supabase = await createClient();
  const mine = { user_id: me.id, listing_id: id };
  const { error } = saved ? await supabase.from("listing_saves").insert(mine) : await supabase.from("listing_saves").delete().match(mine);
  // 23505 : déjà en favori (double appui), le résultat voulu est atteint.
  if (error && error.code !== "23505") return { ok: false, message: friendlyError(error) };
  revalidatePath("/marche", "layout");
  return { ok: true };
}
