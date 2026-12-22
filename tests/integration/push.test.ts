import { randomBytes, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, createMember, type Member } from "../helpers";

let awa: Member, issa: Member;
beforeAll(async () => {
  [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
});

const device = (host = "fcm.googleapis.com") => ({
  p_endpoint: `https://${host}/fcm/send/${randomUUID()}`,
  p_p256dh: randomBytes(65).toString("base64url"),
  p_auth: randomBytes(16).toString("base64url"),
});
const save = (m: Member, d: ReturnType<typeof device>) => m.db.rpc("save_push_subscription", d);
const mine = async (m: Member) => (await m.db.from("push_subscriptions").select("endpoint")).data!.map((r) => r.endpoint as string);

describe("notifications du téléphone", () => {
  it("chacun ne voit que ses appareils, jamais leurs clés", async () => {
    const d = device();
    expect((await save(awa, d)).error).toBeNull();
    expect(await mine(awa)).toEqual([d.p_endpoint]);
    expect(await mine(issa)).toEqual([]);
    expect((await awa.db.from("push_subscriptions").select("auth")).error).not.toBeNull();
    expect((await awa.db.from("push_subscriptions").delete().eq("user_id", awa.id)).error).not.toBeNull();
    await issa.db.rpc("remove_push_subscription", { p_endpoint: d.p_endpoint });
    expect(await mine(awa)).toEqual([d.p_endpoint]);
    // Le même téléphone passe à un autre membre.
    await save(issa, d);
    expect([await mine(awa), await mine(issa)]).toEqual([[], [d.p_endpoint]]);
    await issa.db.rpc("remove_push_subscription", { p_endpoint: d.p_endpoint });
    expect(await mine(issa)).toEqual([]);
  });

  it("n'accepte que les services d'envoi des navigateurs", async () => {
    for (const host of ["evil.example", "fcm.googleapis.com.evil.example", "fcm.googleapis.com@evil.example", "127.0.0.1", "fcm.googleapis.com:99"]) {
      expect((await save(awa, device(host))).error, host).not.toBeNull();
    }
    expect((await save(awa, { ...device(), p_auth: "x" })).error).not.toBeNull();
    expect((await save(awa, device("updates.push.services.mozilla.com"))).error).toBeNull();
    await awa.db.rpc("remove_push_subscription");
    expect(await mine(awa)).toEqual([]);
  });

  it("garde les dix appareils les plus récents", async () => {
    const m = await createMember("multi");
    const all = Array.from({ length: 12 }, () => device());
    for (const d of all) expect((await save(m, d)).error).toBeNull();
    expect((await mine(m)).sort()).toEqual(all.slice(2).map((d) => d.p_endpoint).sort());
  });

  it("les fonctions d'envoi sont fermées aux membres et exigent le code secret", async () => {
    const args = { p_secret: "0".repeat(64) };
    for (const [name, more] of [["push_job", {}], ["push_set_keys", { p_public: "a", p_private: "b" }], ["push_forget", { p_ids: [] }]] as const) {
      expect((await awa.db.rpc(name, { ...args, ...more })).error?.code, name).toBe("42501");
      expect((await admin.rpc(name, { ...args, ...more })).error?.message, name).toBe("forbidden");
    }
  });

  it("une notification est créée même si l'envoi n'est pas en place", async () => {
    await save(awa, device());
    expect((await issa.db.from("follows").insert({ follower_id: issa.id, following_id: awa.id })).error).toBeNull();
    expect((await awa.db.from("notifications").select("type")).data).toEqual([{ type: "follow" }]);
  });
});
