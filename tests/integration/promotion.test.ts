import { beforeEach, describe, expect, it } from "vitest";
import { admin, createMember, createPost, type Member } from "../helpers";

let chef: Member, awa: Member, issa: Member;
beforeEach(async () => {
  [chef, awa, issa] = await Promise.all([createMember("chef"), createMember("awa"), createMember("issa")]);
  await admin.from("user_roles").insert({ user_id: chef.id, role: "admin" });
  // Les publicités des autres tests ne doivent pas se mélanger à celles-ci.
  await admin.from("sponsorships").delete().neq("status", "");
  await setPayments(chef, false);
});

const PRICES = { 1: 500, 3: 1200, 7: 2500, 14: 4500, 30: 9000 };
const setPayments = (m: Member, p_enabled: boolean, more = {}) =>
  m.db.rpc("save_payment_settings", { p_enabled, p_holder: "Titulaire Test", p_orange: "70000000", p_moov: "", p_prices: PRICES, ...more });

/** Badge ouvert, au prix de 15 000 FCFA. */
const openBadge = (p_badge: number | null = 15000) => setPayments(chef, false, { p_badge });

const PROOF = "Ma page officielle : https://example.com/awa";
const askBadge = (m: Member) => m.db.rpc("request_verification", { p_category: "business", p_evidence: PROOF });
const badge = async (m: Member) => (await admin.from("profiles").select("is_verified,account_type").eq("id", m.id).single()).data;
const ask = (m: Member, p_post: string, p_country: string | null = null, p_days = 3) =>
  m.db.rpc("request_sponsorship", { p_post, p_country, p_days });
const adOf = async (post: string) => (await admin.from("sponsorships").select("id,status,reach").eq("post_id", post).order("created_at", { ascending: false }).limit(1).single()).data!;
const decide = (m: Member, p_id: string, p_action: string) => m.db.rpc("decide_sponsorship", { p_id, p_action });
const shown = async (m: Member) => (await m.db.rpc("next_sponsored")).data?.[0]?.post_id as string | undefined;
const types = async (m: Member) => ((await m.db.from("notifications").select("type")).data ?? []).map((n) => n.type as string);
async function activeAd(country: string | null = null) {
  const post = await createPost(awa, "Boutique");
  await ask(awa, post, country);
  const { id } = await adOf(post);
  expect((await decide(chef, id, "approve")).error).toBeNull();
  return { post, id };
}

const ref = () => `PP${Date.now()}.${Math.floor(Math.random() * 1e6)}`;
const DAY = 86_400_000;
/** Demande ouverte de badge, et son paiement déclaré. */
const openRequest = async (m: Member) => (await admin.from("verification_requests").select("id,status,amount").eq("user_id", m.id).in("status", ["pending", "awaiting_payment"]).single()).data!;
const badgePayment = async (id: string) =>
  (await admin.from("ad_payments").select("id,status,amount").eq("verification_id", id).order("created_at", { ascending: false }).limit(1).single()).data!;
const settleBadge = async (id: string, p_received = true) => chef.db.rpc("decide_ad_payment", { p_payment: (await badgePayment(id)).id, p_received });
async function buyBadge(m: Member) {
  expect((await askBadge(m)).error).toBeNull();
  const { id } = await openRequest(m);
  expect((await pay(m, id, ref())).error).toBeNull();
  expect((await settleBadge(id)).error).toBeNull();
  return id;
}
const endsAt = async (id: string) => new Date((await admin.from("verification_requests").select("ends_at").eq("id", id).single()).data!.ends_at).getTime();
const setEnd = (id: string, days: number) => admin.from("verification_requests").update({ ends_at: new Date(Date.now() + days * DAY).toISOString() }).eq("id", id);

describe("badge de vérification payant", () => {
  it("reste fermé sans prix, et se paie avant d'être examiné", async () => {
    expect((await askBadge(awa)).error?.message).toBe("badge_closed");
    expect((await setPayments(chef, false, { p_badge: 15000, p_orange: "" })).error).not.toBeNull(); // un prix sans numéro
    expect((await openBadge()).error).toBeNull();
    expect((await awa.db.rpc("badge_price")).data).toBe(15000);
    expect((await askBadge(awa)).error).toBeNull();
    expect((await askBadge(awa)).error?.message).toBe("already_requested");
    const { id, ...request } = await openRequest(awa);
    expect(request).toEqual({ status: "awaiting_payment", amount: 15000 });
    expect((await chef.db.rpc("decide_verification", { p_id: id, p_approve: true })).error?.message).toBe("content_gone"); // jamais donné sans paiement
    expect((await chef.db.rpc("admin_requests")).data.verifications.some((r: { id: string }) => r.id === id)).toBe(false);
    expect((await awa.db.rpc("payment_details", { p_id: id })).data.orange).toBe("70000000");
    expect((await issa.db.rpc("payment_details", { p_id: id })).data).toBeNull();
    expect((await pay(awa, id, ref(), { p_proof: null })).error?.message).toBe("proof_missing");
    expect((await issa.db.rpc("submit_ad_payment", { p_id: id, p_operator: "orange", p_reference: ref(), ...PAYER, p_proof: "x" })).error?.message).toBe("content_gone");
    expect((await pay(awa, id, ref())).error).toBeNull();
    expect((await pay(awa, id, ref())).error?.message).toBe("payment_in_review");
    expect((await awa.db.rpc("cancel_verification", { p_id: id })).error?.message).toBe("payment_in_review");
  });

  it("est donné pour un an, par l'administrateur seul", async () => {
    await openBadge();
    await askBadge(awa);
    const { id } = await openRequest(awa);
    await pay(awa, id, ref());
    const payment = await badgePayment(id);
    expect(payment.amount).toBe(15000);
    const alerts = async () => (await chef.db.from("notifications").select("type,actor_id").eq("type", "admin_badge")).data;
    expect(await alerts()).toEqual([{ type: "admin_badge", actor_id: awa.id }]);
    expect((await chef.db.rpc("admin_requests")).data.verifications.find((r: { id: string }) => r.id === id)).toMatchObject({ amount: 15000, renewal: false, payment: { id: payment.id, last_name: "Traoré" } });
    await admin.from("user_roles").insert({ user_id: issa.id, role: "moderator" });
    for (const m of [awa, issa]) {
      expect((await m.db.rpc("decide_ad_payment", { p_payment: payment.id, p_received: true })).error?.message).toBe("not_moderator");
      expect((await m.db.rpc("decide_verification", { p_id: id, p_approve: false })).error?.message).toBe("not_moderator");
      expect((await m.db.rpc("admin_requests")).error?.message).toBe("not_moderator");
      expect((await m.db.rpc("revoke_verification", { p_user: chef.id })).error?.message).toBe("not_moderator");
    }
    expect((await issa.db.from("verification_requests").select("id")).data).toEqual([]);
    expect((await awa.db.from("verification_requests").update({ status: "approved" }).eq("id", id)).error).not.toBeNull();
    expect((await settleBadge(id)).error).toBeNull();
    expect((await settleBadge(id)).error?.message).toBe("content_gone");
    expect(await badge(awa)).toEqual({ is_verified: true, account_type: "business" });
    expect(Math.round((await endsAt(id) - Date.now()) / DAY)).toBeGreaterThanOrEqual(365);
    expect([await types(awa), await alerts()]).toEqual([["verified"], []]);
    expect((await askBadge(awa)).error?.message).toBe("already_verified");
  });

  it("rembourse si les preuves sont refusées, et laisse corriger un paiement introuvable", async () => {
    await openBadge();
    await askBadge(awa);
    const { id } = await openRequest(awa);
    await pay(awa, id, ref());
    expect((await settleBadge(id, false)).error).toBeNull();
    expect([(await badge(awa))?.is_verified, (await openRequest(awa)).status, await types(awa)]).toEqual([false, "awaiting_payment", ["payment_missing"]]);
    expect((await pay(awa, id, ref())).error).toBeNull();
    const { id: payment } = await badgePayment(id);
    expect((await chef.db.rpc("decide_verification", { p_id: id, p_approve: false, p_note: "Preuves insuffisantes" })).error).toBeNull();
    expect([(await badgePayment(id)).status, (await badge(awa))?.is_verified]).toEqual(["to_refund", false]);
    expect((await chef.db.rpc("admin_payment_settings")).data.payments.find((p: { id: string }) => p.id === payment)).toMatchObject({ badge: true, status: "to_refund" });
    expect((await chef.db.rpc("mark_ad_refunded", { p_payment: payment })).error).toBeNull();
    expect((await badgePayment(id)).status).toBe("refunded");
    // Une demande non payée s'annule, par son auteur seulement.
    await askBadge(awa);
    const again = await openRequest(awa);
    expect((await issa.db.rpc("cancel_verification", { p_id: again.id })).error?.message).toBe("content_gone");
    expect((await awa.db.rpc("cancel_verification", { p_id: again.id })).error).toBeNull();
  });

  it("disparaît au changement de nom, puis se redemande sans payer deux fois", async () => {
    await openBadge();
    const first = await buyBadge(awa);
    await awa.db.from("profiles").update({ bio: "x" }).eq("id", awa.id);
    expect((await badge(awa))?.is_verified).toBe(true);
    await awa.db.from("profiles").update({ display_name: "Une autre marque" }).eq("id", awa.id);
    expect(await badge(awa)).toEqual({ is_verified: false, account_type: "standard" });
    expect((await askBadge(awa)).error).toBeNull();
    const second = await openRequest(awa);
    expect(second).toMatchObject({ status: "pending", amount: null });
    expect((await chef.db.rpc("decide_verification", { p_id: second.id, p_approve: true })).error).toBeNull();
    expect((await badge(awa))?.is_verified).toBe(true);
    expect(await endsAt(second.id)).toBe(await endsAt(first)); // pas un jour de plus
    // Retiré par l'administrateur : il faut payer de nouveau.
    expect((await chef.db.rpc("revoke_verification", { p_user: awa.id })).error).toBeNull();
    expect((await badge(awa))?.is_verified).toBe(false);
    expect((await askBadge(awa)).error).toBeNull();
    expect((await openRequest(awa)).status).toBe("awaiting_payment");
  });

  it("se renouvelle dans le dernier mois, et ajoute un an au temps restant", async () => {
    await openBadge();
    const first = await buyBadge(awa);
    await setEnd(first, 20);
    const second = await buyBadge(awa);
    expect((await endsAt(second) - await endsAt(first)) / DAY).toBeGreaterThanOrEqual(365);
  });

  it("prévient avant la fin, puis retire le badge", async () => {
    await openBadge();
    const [a, i] = [await buyBadge(awa), await buyBadge(issa)];
    await Promise.all([setEnd(a, 10), setEnd(i, 100)]);
    const end = () => admin.rpc("end_badges");
    expect((await awa.db.rpc("end_badges")).error).not.toBeNull();
    expect((await end()).error).toBeNull();
    await end();
    expect((await types(awa)).sort()).toEqual(["badge_ending", "verified"]);
    expect([(await badge(awa))?.is_verified, await types(issa)]).toEqual([true, ["verified"]]);
    await setEnd(a, -1);
    await end();
    expect([await badge(awa), (await badge(issa))?.is_verified]).toEqual([{ is_verified: false, account_type: "standard" }, true]);
    expect(await types(awa)).toContain("badge_ended");
    expect((await askBadge(awa)).error).toBeNull();
    expect((await openRequest(awa)).status).toBe("awaiting_payment");
  });

  it("ne coûte rien à l'administrateur, et garde une trace sans nom après suppression du compte", async () => {
    expect((await askBadge(chef)).error).toBeNull();
    const mine = await openRequest(chef);
    expect(mine.status).toBe("pending");
    expect((await chef.db.rpc("decide_verification", { p_id: mine.id, p_approve: true })).error).toBeNull();
    expect((await badge(chef))?.is_verified).toBe(true);
    await openBadge();
    const id = await buyBadge(awa);
    const { id: payment } = await badgePayment(id);
    expect((await awa.db.rpc("delete_my_account")).error).toBeNull();
    const { data } = await admin.from("ad_payments").select("user_id,verification_id,amount,payer_phone,proof_path").eq("id", payment).single();
    expect(data).toEqual({ user_id: null, verification_id: null, amount: 15000, payer_phone: null, proof_path: null });
  });
});

describe("publications sponsorisées", () => {
  it("n'accepte que ses propres publications publiques", async () => {
    const [post, reserved] = [await createPost(awa, "x"), await createPost(awa, "x", "followers")];
    expect((await ask(issa, post)).error?.message).toBe("not_sponsorable");
    expect((await ask(awa, reserved)).error?.message).toBe("not_sponsorable");
    expect((await ask(awa, post, null, 31)).error).not.toBeNull();
    expect((await ask(awa, post)).error).toBeNull();
    expect((await ask(awa, post)).error?.message).toBe("already_requested");
    expect(await shown(issa)).toBeUndefined();
    const { id } = await adOf(post);
    expect((await decide(awa, id, "approve")).error?.message).toBe("not_moderator");
    expect((await awa.db.from("sponsorships").update({ status: "active" }).eq("id", id)).error).not.toBeNull();
    expect((await decide(chef, id, "refuse")).error).toBeNull();
    expect(await types(awa)).toEqual(["sponsor_refused"]);
  });
  it("s'affiche aux autres et compte chaque personne une seule fois", async () => {
    const { post, id } = await activeAd();
    expect([await shown(issa), await shown(awa)]).toEqual([post, undefined]);
    for (const m of [issa, issa, chef, awa]) await m.db.rpc("record_sponsored_view", { p_id: id });
    expect((await adOf(post)).reach).toBe(2);
    expect((await issa.db.from("sponsorships").select("id")).data).toEqual([]);
    expect((await awa.db.from("sponsorships").select("reach")).data).toEqual([{ reach: 2 }]);
  });
  it("n'utilise le pays qu'avec l'accord du membre", async () => {
    const { post } = await activeAd("BF");
    expect(await shown(issa)).toBeUndefined();
    const agree = await issa.db.from("profile_private").update({ ads_by_country: true }).eq("user_id", issa.id).select("ads_by_country");
    expect(agree.data).toEqual([{ ads_by_country: true }]);
    expect(await shown(issa)).toBe(post);
    await issa.db.from("profiles").update({ country: "FR" }).eq("id", issa.id);
    expect(await shown(issa)).toBeUndefined();
    expect((await issa.db.from("profile_private").update({ birth_date: "1990-01-01" }).eq("user_id", issa.id)).error).not.toBeNull();
  });
  it("s'arrête : blocage, retrait, fin, arrêt par l'annonceur", async () => {
    const { post, id } = await activeAd();
    await issa.db.from("blocks").insert({ blocker_id: issa.id, blocked_id: awa.id });
    expect(await shown(issa)).toBeUndefined();
    await issa.db.from("blocks").delete().eq("blocked_id", awa.id);
    await chef.db.rpc("moderate", { p_kind: "post", p_id: post, p_action: "remove", p_reason: "scam" });
    expect(await shown(issa)).toBeUndefined();
    await chef.db.rpc("moderate", { p_kind: "post", p_id: post, p_action: "restore" });
    expect(await shown(issa)).toBe(post);
    await admin.from("sponsorships").update({ ends_at: new Date(Date.now() - 1000).toISOString() }).eq("id", id);
    expect(await shown(issa)).toBeUndefined();
    expect((await ask(awa, post)).error).toBeNull(); // terminée : on peut recommencer
    const again = await adOf(post);
    expect((await issa.db.rpc("cancel_sponsorship", { p_id: again.id })).error?.message).toBe("content_gone");
    expect((await awa.db.rpc("cancel_sponsorship", { p_id: again.id })).error).toBeNull();
    expect((await decide(chef, again.id, "approve")).error?.message).toBe("content_gone");
  });
  it("laisse chacun supprimer son compte", async () => {
    const { id } = await activeAd();
    await issa.db.rpc("record_sponsored_view", { p_id: id });
    await askBadge(awa);
    expect((await issa.db.rpc("delete_my_account")).error).toBeNull();
    expect((await awa.db.rpc("delete_my_account")).error).toBeNull();
    expect((await chef.db.rpc("admin_requests")).error).toBeNull();
  });
});

const PAYER = { p_first_name: "Awa", p_last_name: "Traoré", p_phone: "70112233" };
const upload = async (m: Member) => {
  const path = `${m.id}/${crypto.randomUUID()}.webp`;
  const { error } = await m.db.storage.from("payment-proofs").upload(path, new Blob([new Uint8Array([1])], { type: "image/webp" }));
  return { path, error };
};
const pay = async (m: Member, p_id: string, p_reference: string, more = {}) =>
  m.db.rpc("submit_ad_payment", { p_id, p_operator: "orange", p_reference, ...PAYER, p_proof: (await upload(m)).path, ...more });

describe("paiement manuel des publicités", () => {
  const settle = (m: Member, p_payment: string, p_received: boolean) => m.db.rpc("decide_ad_payment", { p_payment, p_received });
  const ref = () => `PP${Date.now()}.${Math.floor(Math.random() * 1e6)}`;
  const paymentOf = async (id: string) =>
    (await admin.from("ad_payments").select("id,status,amount").eq("sponsorship_id", id).order("created_at", { ascending: false }).limit(1).single()).data!;
  async function paidAd() {
    const post = await createPost(awa, "Boutique");
    expect((await ask(awa, post)).error).toBeNull();
    return { post, id: (await adOf(post)).id };
  }

  it("se règle par l'administrateur seulement, et refuse un réglage incomplet", async () => {
    await admin.from("user_roles").insert({ user_id: issa.id, role: "moderator" });
    for (const m of [awa, issa]) {
      expect((await setPayments(m, true)).error?.message).toBe("not_moderator");
      expect((await m.db.rpc("admin_payment_settings")).error?.message).toBe("not_moderator");
    }
    expect((await awa.db.rpc("ad_prices")).data).toBeNull();
    expect((await setPayments(chef, true, { p_orange: "" })).error).not.toBeNull();
    expect((await setPayments(chef, true, { p_holder: " " })).error).not.toBeNull();
    expect((await setPayments(chef, true, { p_prices: { 1: 500 } })).error?.message).toBe("invalid_action");
    expect((await setPayments(chef, true, { p_prices: { ...PRICES, 1: 5 } })).error).not.toBeNull();
    expect((await awa.db.rpc("ad_prices")).data).toBeNull();
    expect((await setPayments(chef, true)).error).toBeNull();
    expect((await awa.db.rpc("ad_prices")).data).toEqual(PRICES);
  });

  it("ne démarre qu'après vérification, au prix annoncé à la demande", async () => {
    await setPayments(chef, true);
    const post = await createPost(awa, "Boutique");
    expect((await ask(awa, post, null, 5)).error?.message).toBe("invalid_action"); // durée sans prix
    await ask(awa, post);
    const { id } = await adOf(post);
    const details = async (m: Member) => (await m.db.rpc("payment_details", { p_id: id })).data;
    await setPayments(chef, true, { p_prices: { ...PRICES, 3: 9999 } });
    expect((await decide(chef, id, "approve")).error?.message).toBe("content_gone"); // rien n'est en ligne sans paiement
    expect([await shown(issa), (await adOf(post)).status]).toEqual([undefined, "awaiting_payment"]);
    expect(await details(awa)).toEqual({
      holder: "Titulaire Test", orange: "70000000", moov: null, wave: null, orange_code: "*144*2*1*NUMERO*MONTANT#", moov_code: "*555#",
    });
    expect(await details(issa)).toBeNull();
    expect((await pay(issa, id, ref())).error?.message).toBe("content_gone");
    expect((await pay(awa, id, "x")).error).not.toBeNull();
    expect((await pay(awa, id, ref().toLowerCase())).error).toBeNull();
    expect((await pay(awa, id, ref())).error?.message).toBe("payment_in_review");
    expect((await awa.db.rpc("cancel_sponsorship", { p_id: id })).error?.message).toBe("payment_in_review");
    const payment = await paymentOf(id);
    expect(payment.amount).toBe(1200);
    expect((await settle(awa, payment.id, true)).error?.message).toBe("not_moderator");
    expect((await awa.db.from("ad_payments").update({ status: "confirmed" }).eq("id", payment.id)).error).not.toBeNull();
    expect((await issa.db.from("ad_payments").select("id")).data).toEqual([]);
    expect((await chef.db.rpc("admin_requests")).data.ads[0].payment.id).toBe(payment.id);
    expect((await settle(chef, payment.id, true)).error).toBeNull();
    expect((await settle(chef, payment.id, true)).error?.message).toBe("content_gone");
    expect(await shown(issa)).toBe(post);
    expect(await types(awa)).toEqual(["sponsor_active"]);
  });

  it("refuse un numéro de transaction déjà utilisé et permet de corriger", async () => {
    await setPayments(chef, true);
    const [one, two] = [await paidAd(), await paidAd()];
    const reference = ref();
    await pay(awa, one.id, reference);
    expect((await pay(awa, two.id, reference.toLowerCase())).error?.message).toBe("reference_used");
    expect((await settle(chef, (await paymentOf(one.id)).id, false)).error).toBeNull();
    expect([await shown(issa), (await adOf(one.post)).status]).toEqual([undefined, "awaiting_payment"]);
    expect((await pay(awa, one.id, reference)).error).toBeNull();
    expect((await settle(chef, (await paymentOf(one.id)).id, true)).error).toBeNull();
    expect((await decide(chef, two.id, "refuse")).error).toBeNull();
  });

  it("suit le remboursement d'une publicité refusée après paiement", async () => {
    await setPayments(chef, true);
    const { id } = await paidAd();
    await pay(awa, id, ref());
    const { id: payment } = await paymentOf(id);
    const refunded = (m: Member) => m.db.rpc("mark_ad_refunded", { p_payment: payment });
    expect((await refunded(chef)).error?.message).toBe("content_gone"); // rien à rembourser
    expect((await decide(chef, id, "refuse")).error).toBeNull();
    expect([(await paymentOf(id)).status, await shown(issa)]).toEqual(["to_refund", undefined]);
    expect((await settle(chef, payment, true)).error?.message).toBe("content_gone");
    expect((await refunded(awa)).error?.message).toBe("not_moderator");
    expect((await refunded(chef)).error).toBeNull();
    expect((await paymentOf(id)).status).toBe("refunded");
    expect((await refunded(chef)).error?.message).toBe("content_gone");
    expect(await types(awa)).toEqual(["sponsor_refused"]);
  });

  it("exige l'identité et une capture que seuls le payeur et l'administrateur voient", async () => {
    await setPayments(chef, true, { p_orange: "", p_wave: "70000001" });
    expect((await upload(awa)).error).not.toBeNull(); // rien à payer : pas d'envoi
    const { id } = await paidAd();
    const { path, error } = await upload(awa);
    expect(error).toBeNull();
    expect((await upload(issa)).error).not.toBeNull();
    for (const missing of [{ p_first_name: " " }, { p_last_name: "" }, { p_phone: null }, { p_proof: null }, { p_proof: `${awa.id}/absente.webp` }]) {
      expect((await pay(awa, id, ref(), { p_proof: path, ...missing })).error?.message).toBe("proof_missing");
    }
    expect((await pay(awa, id, ref(), { p_phone: "12" })).error).not.toBeNull();
    expect((await pay(awa, id, ref(), { p_operator: "wave", p_proof: path })).error).toBeNull();
    await admin.from("user_roles").insert({ user_id: issa.id, role: "moderator" });
    const reads = async (m: Member) => (await m.db.storage.from("payment-proofs").download(path)).error === null;
    expect([await reads(awa), await reads(chef), await reads(issa)]).toEqual([true, true, false]);
    await awa.db.storage.from("payment-proofs").remove([path]);
    expect(await reads(chef)).toBe(true); // une preuve ne s'efface pas
    expect((await chef.db.rpc("admin_requests")).data.ads[0].payment).toMatchObject({
      operator: "wave", first_name: "Awa", last_name: "Traoré", phone: "70112233", proof: path,
    });
    for (const p_orange_code of ["0612345678", "*144*2*1*NUMERO#;", "*144"]) expect((await setPayments(chef, true, { p_orange_code })).error).not.toBeNull();
  });

  it("garde une trace sans nom si le compte est supprimé", async () => {
    await setPayments(chef, true);
    const { id } = await paidAd();
    await pay(awa, id, ref());
    const payment = await paymentOf(id);
    expect((await awa.db.rpc("delete_my_account")).error).toBeNull();
    const { data } = await admin.from("ad_payments").select("user_id,sponsorship_id,amount,payer_first_name,payer_last_name,payer_phone,proof_path").eq("id", payment.id).single();
    expect(data).toEqual({
      user_id: null, sponsorship_id: null, amount: 1200, payer_first_name: null, payer_last_name: null, payer_phone: null, proof_path: null,
    });
    expect((await settle(chef, payment.id, true)).error?.message).toBe("content_gone");
  });
});

describe("alertes de l'administrateur", () => {
  const alerts = async (m: Member) =>
    (await m.db.from("notifications").select("type,actor_id").like("type", "admin_%")).data!.map((n) => [n.type, n.actor_id]);

  it("prévient l'administrateur seul, puis s'efface quand c'est traité", async () => {
    await setPayments(chef, true);
    const post = await createPost(awa, "Boutique");
    await ask(awa, post);
    expect(await alerts(chef)).toEqual([]); // pas encore payée : rien à faire
    const { id } = await adOf(post);

    const declare = () => pay(awa, id, `AL${Date.now()}.${Math.floor(Math.random() * 1e6)}`);
    const settle = async (p_received: boolean) => {
      const { data } = await admin.from("ad_payments").select("id").eq("sponsorship_id", id).eq("status", "submitted").single();
      return chef.db.rpc("decide_ad_payment", { p_payment: data!.id, p_received });
    };
    expect((await declare()).error).toBeNull();
    expect(await alerts(chef)).toEqual([["admin_payment", awa.id]]);
    expect([await alerts(awa), await alerts(issa)]).toEqual([[], []]);
    expect((await settle(false)).error).toBeNull();
    expect(await alerts(chef)).toEqual([]);
    // Une nouvelle déclaration prévient de nouveau.
    await declare();
    expect(await alerts(chef)).toEqual([["admin_payment", awa.id]]);
    expect((await settle(true)).error).toBeNull();
    expect(await alerts(chef)).toEqual([]);
  });

  it("s'efface si le membre annule, et ignore ses propres demandes", async () => {
    const post = await createPost(awa, "Boutique");
    await ask(awa, post);
    expect(await alerts(chef)).toEqual([["admin_ad", awa.id]]);
    await awa.db.rpc("cancel_sponsorship", { p_id: (await adOf(post)).id });
    expect(await alerts(chef)).toEqual([]);
    await ask(chef, await createPost(chef, "Le mien"));
    expect(await alerts(chef)).toEqual([]);
  });
});
