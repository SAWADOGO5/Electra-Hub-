import { beforeEach, describe, expect, it } from "vitest";
import { admin, createMember, createPost, type Member } from "../helpers";

let awa: Member, chef: Member;
const PRICES = { 1: 500, 3: 1200, 7: 2500, 14: 4500, 30: 9000 };
beforeEach(async () => {
  [awa, chef] = await Promise.all([createMember("awa"), createMember("chef")]);
  await admin.from("user_roles").insert({ user_id: chef.id, role: "admin" });
  await admin.from("sponsorships").delete().neq("status", "");
  await chef.db.rpc("save_payment_settings", { p_enabled: true, p_holder: "Test", p_orange: "70000000", p_moov: "", p_prices: PRICES });
});

const code = async (m: Member) => (await m.db.from("profile_private").select("invite_code").single()).data!.invite_code as string;
const join = async (m: Member, inviter: Member) => (await m.db.rpc("accept_invitation", { p_code: await code(inviter) })).data as boolean;
const days = async (m: Member) => (await m.db.rpc("free_ad_days")).data as number;
const ask = (m: Member, p_post: string, p_days = 1) => m.db.rpc("request_sponsorship", { p_post, p_country: null, p_days, p_use_free: true });
const ad = async (post: string) => (await admin.from("sponsorships").select("id,status,amount,free_days").eq("post_id", post).single()).data!;
async function reward(m: Member) {
  const friend = await createMember("ami");
  expect(await join(friend, m)).toBe(true);
  await createPost(friend, "Première");
  return friend;
}

describe("parrainage", () => {
  it("récompense la première publication visible, une seule fois", async () => {
    const issa = await createMember("issa");
    expect(await join(issa, awa)).toBe(true);
    expect(await days(awa)).toBe(0);
    await createPost(issa, "Pour moi", "private");
    expect(await days(awa)).toBe(0);
    await createPost(issa, "Bonjour");
    await createPost(issa, "Encore");
    expect(await days(awa)).toBe(1);
    const { data } = await awa.db.from("notifications").select("type,actor_id");
    expect(data).toEqual([{ type: "referral", actor_id: issa.id }]);
  });
  it("refuse les abus", async () => {
    const issa = await createMember("issa");
    expect(await join(awa, awa)).toBe(false);
    expect((await issa.db.rpc("accept_invitation", { p_code: "inconnu" })).data).toBe(false);
    expect(await join(issa, awa)).toBe(true);
    expect(await join(issa, chef)).toBe(false); // un seul parrain
    const old = await createMember("ancien");
    await createPost(old, "Déjà là");
    expect(await join(old, awa)).toBe(false);
    for (const m of [awa, issa]) {
      expect((await m.db.from("referrals").insert({ referred_id: chef.id, referrer_id: m.id })).error).not.toBeNull();
      expect((await m.db.from("ad_day_entries").insert({ user_id: m.id, days: 30, reason: "referral" })).error).not.toBeNull();
      expect((await m.db.from("profile_private").update({ invite_code: "aaaaaaaaaa" }).eq("user_id", m.id)).error).not.toBeNull();
    }
    // Ni le code ni les parrainages des autres ne sont lisibles.
    expect((await chef.db.from("referrals").select("*")).data).toEqual([]);
    expect((await issa.db.from("profile_private").select("invite_code").eq("user_id", awa.id)).data).toEqual([]);
  });
  it("paie une publicité avec les jours, sans dépasser le solde", async () => {
    await reward(awa);
    const [first, second] = [await createPost(awa, "Une"), await createPost(awa, "Deux")];
    expect((await ask(awa, first, 3)).error?.message).toBe("not_enough_days");
    // Deux demandes au même instant : le jour n'est dépensé qu'une fois.
    const results = await Promise.all([ask(awa, first), ask(awa, second)]);
    expect(results.map((r) => r.error?.message ?? "ok").sort()).toEqual(["not_enough_days", "ok"]);
    expect(await days(awa)).toBe(0);
    const row = await ad(results[0]!.error ? second : first);
    expect(row).toMatchObject({ status: "pending", amount: null, free_days: 1 });
    expect((await chef.db.rpc("decide_sponsorship", { p_id: row.id, p_action: "approve" })).error).toBeNull();
    expect(await ad(results[0]!.error ? second : first)).toMatchObject({ status: "active" });
    // Commencée puis arrêtée : les jours ne sont pas rendus.
    await awa.db.rpc("cancel_sponsorship", { p_id: row.id });
    expect(await days(awa)).toBe(0);
  });
  it("rend les jours si la demande est refusée, annulée ou supprimée", async () => {
    await reward(awa);
    for (const end of ["refuse", "cancel", "delete"]) {
      const post = await createPost(awa, end);
      expect((await ask(awa, post)).error).toBeNull();
      expect(await days(awa)).toBe(0);
      const { id } = await ad(post);
      if (end === "refuse") await chef.db.rpc("decide_sponsorship", { p_id: id, p_action: "refuse" });
      if (end === "cancel") await awa.db.rpc("cancel_sponsorship", { p_id: id });
      await awa.db.from("posts").delete().eq("id", post);
      expect(await days(awa)).toBe(1);
    }
    // Supprimer le compte avec une demande en cours reste possible.
    await ask(awa, await createPost(awa, "Fin"));
    expect((await awa.db.rpc("delete_my_account")).error).toBeNull();
  });
  it("s'arrête à 30 récompenses en 30 jours", async () => {
    const friends = await Promise.all(Array.from({ length: 30 }, () => createMember("f", { complete: false })));
    await admin.from("referrals").insert(friends.map((f) => ({ referred_id: f.id, referrer_id: awa.id, validated_at: new Date().toISOString() })));
    await reward(awa);
    expect(await days(awa)).toBe(0);
  });
});
