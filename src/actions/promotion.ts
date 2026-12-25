"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { DAYS } from "@/lib/promotion";
import { getAdPrices } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { isStoreApp } from "@/lib/store";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { adPaymentSchema, fieldErrors, paymentSettingsSchema, requestDecisionSchema, sponsorshipSchema, verificationSchema } from "@/lib/validation";

const STORE_REFUSAL = "Cette action n'est pas disponible dans cette version de l'application.";

/** Appelle une fonction de la base, qui vérifie elle-même les droits et l'état de la demande. */
async function call(name: string, args: Record<string, unknown>): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args);
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function requestVerification(_: ActionState, form: FormData): Promise<ActionState> {
  await requireMember();
  const parsed = verificationSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  if (await isStoreApp()) return { ok: false, message: STORE_REFUSAL };
  return call("request_verification", { p_category: parsed.data.category, p_evidence: parsed.data.evidence });
}

export async function cancelVerification(id: string): Promise<ActionState> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  return call("cancel_verification", { p_id: id });
}

export async function requestSponsorship(_: ActionState, form: FormData): Promise<ActionState> {
  await requireMember();
  const parsed = sponsorshipSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const { post_id, country, days, free } = parsed.data;
  if (free !== "on" && (await isStoreApp()) && (await getAdPrices())) return { ok: false, message: STORE_REFUSAL };
  return call("request_sponsorship", { p_post: post_id, p_country: country || null, p_days: days, p_use_free: free === "on" });
}

export async function cancelSponsorship(id: string): Promise<ActionState> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  return call("cancel_sponsorship", { p_id: id });
}

/** Le membre déclare avoir payé ; rien ne démarre avant la vérification de l'administrateur. */
export async function submitAdPayment(_: ActionState, form: FormData): Promise<ActionState> {
  await requireMember();
  const parsed = adPaymentSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  if (await isStoreApp()) return { ok: false, message: STORE_REFUSAL };
  const { id, operator, reference, first_name, last_name, phone, proof } = parsed.data;
  return call("submit_ad_payment", { p_id: id, p_operator: operator, p_reference: reference, p_first_name: first_name, p_last_name: last_name, p_phone: phone, p_proof: proof });
}

export async function savePaymentSettings(_: ActionState, form: FormData): Promise<ActionState> {
  await requireMember();
  const parsed = paymentSettingsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const v = parsed.data;
  const prices = Object.fromEntries(DAYS.flatMap((n) => (v[`price_${n}`] ? [[n, Number(v[`price_${n}`])]] : [])));
  const result = await call("save_payment_settings", {
    p_enabled: v.enabled === "on",
    p_holder: v.holder,
    p_orange: v.orange,
    p_moov: v.moov,
    p_orange_code: v.orange_code,
    p_moov_code: v.moov_code,
    p_wave: v.wave,
    p_prices: prices,
    p_badge: v.badge ? Number(v.badge) : null,
    p_shop_month: v.shop_month ? Number(v.shop_month) : null,
    p_shop_year: v.shop_year ? Number(v.shop_year) : null,
  });
  return result.ok ? { ok: true, message: v.enabled ? "Enregistré : les publicités sont payantes." : "Enregistré : les publicités sont gratuites." } : result;
}

/** Compte une personne de plus, au maximum une fois. Un échec est sans conséquence pour le membre. */
export async function recordSponsoredView(id: string): Promise<void> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.rpc("record_sponsored_view", { p_id: id });
}

/** Décisions réservées à l'administrateur. */
export async function decideRequest(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = requestDecisionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: friendlyError(null) };
  const { target, id, action, note } = parsed.data;
  if (target === "badge") return call("revoke_verification", { p_user: id });
  if (target === "verification") return call("decide_verification", { p_id: id, p_approve: action === "approve", p_note: note });
  if (target === "refund") return call("mark_ad_refunded", { p_payment: id });
  if (target === "payment") return call("decide_ad_payment", { p_payment: id, p_received: action === "approve", p_note: note });
  return call("decide_sponsorship", { p_id: id, p_action: action, p_note: note });
}
