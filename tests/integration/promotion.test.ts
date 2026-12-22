import { beforeEach, describe, expect, it } from "vitest";
import { admin, createMember, createPost, type Member } from "../helpers";

let chef: Member, awa: Member, issa: Member;
beforeEach(async () => {
  [chef, awa, issa] = await Promise.all([createMember("chef"), createMember("awa"), createMember("issa")]);
  await admin.from("user_roles").insert({ user_id: chef.id, role: "admin" });
  // Les publicités des autres tests ne doivent pas se mélanger à celles-ci.
  await admin.from("sponsorships").delete().neq("status", "");
});

const PROOF = "Ma page officielle : https://example.com/awa";
const askBadge = (m: Member) => m.db.rpc("request_verification", { p_category: "business", p_evidence: PROOF });
const badge = async (m: Member) => (await admin.from("profiles").select("is_verified,account_type").eq("id", m.id).single()).data;
const requestId = async (m: Member) =>
  (await m.db.from("verification_requests").select("id").eq("status", "pending").single()).data?.id as string;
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

describe("badge de vérification", () => {
  it("se demande une fois, et seul l'administrateur décide", async () => {
    expect((await askBadge(awa)).error).toBeNull();
    expect((await askBadge(awa)).error?.message).toBe("already_requested");
    const id = await requestId(awa);
    const approve = (m: Member) => m.db.rpc("decide_verification", { p_id: id, p_approve: true });
    await admin.from("user_roles").insert({ user_id: issa.id, role: "moderator" });
    for (const m of [awa, issa]) {
      expect((await approve(m)).error?.message).toBe("not_moderator");
      expect((await m.db.rpc("admin_requests")).error?.message).toBe("not_moderator");
      expect((await m.db.rpc("revoke_verification", { p_user: chef.id })).error?.message).toBe("not_moderator");
    }
    expect((await issa.db.from("verification_requests").select("id")).data).toEqual([]);
    expect((await awa.db.from("verification_requests").update({ status: "approved" }).eq("id", id)).error).not.toBeNull();
    expect((await approve(chef)).error).toBeNull();
    expect(await badge(awa)).toEqual({ is_verified: true, account_type: "business" });
    expect(await types(awa)).toEqual(["verified"]);
    expect((await askBadge(awa)).error?.message).toBe("already_verified");
  });
  it("disparaît si le membre change de nom ou si l'administrateur le retire", async () => {
    for (const lose of [
      () => awa.db.from("profiles").update({ display_name: "Une autre marque" }).eq("id", awa.id),
      () => chef.db.rpc("revoke_verification", { p_user: awa.id }),
    ]) {
      await askBadge(awa);
      await chef.db.rpc("decide_verification", { p_id: await requestId(awa), p_approve: true });
      await awa.db.from("profiles").update({ bio: "x" }).eq("id", awa.id);
      expect((await badge(awa))?.is_verified).toBe(true);
      expect((await lose()).error).toBeNull();
      expect(await badge(awa)).toEqual({ is_verified: false, account_type: "standard" });
    }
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
