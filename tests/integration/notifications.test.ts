import { beforeEach, describe, expect, it } from "vitest";
import { admin, createMember, createPost, type Member } from "../helpers";

let awa: Member, issa: Member, lina: Member;
beforeEach(async () => {
  [awa, issa, lina] = await Promise.all([createMember("awa"), createMember("issa"), createMember("lina")]);
});

const types = async (m: Member) =>
  ((await m.db.from("notifications").select("type").order("type")).data ?? []).map((n) => n.type as string);
const comment = async (m: Member, post_id: string, parent_id: string | null = null) =>
  (await m.db.from("comments").insert({ post_id, author_id: m.id, body: "x", parent_id }).select("id").single()).data!.id as string;
const follow = (a: Member, b: Member) => a.db.from("follows").insert({ follower_id: a.id, following_id: b.id });

describe("enregistrements", () => {
  it("restent privés et limités aux publications visibles", async () => {
    const [post, secret] = [await createPost(awa, "utile"), await createPost(awa, "secret", "private")];
    const save = (m: Member, post_id: string, user_id = m.id) => m.db.from("saves").insert({ user_id, post_id });
    expect((await save(issa, post)).error).toBeNull();
    expect((await save(issa, secret)).error).not.toBeNull();
    expect((await save(issa, post, lina.id)).error).not.toBeNull();
    expect((await awa.db.from("saves").select("post_id")).data).toEqual([]);
    const saved = async (m: Member) => (await m.db.from("posts").select("is_saved").eq("id", post).single()).data?.is_saved;
    expect([await saved(issa), await saved(lina)]).toEqual([true, false]);
    await issa.db.from("saves").delete().eq("post_id", post);
    expect(await saved(issa)).toBe(false);
  });
});

describe("notifications", () => {
  it("préviennent d'une réaction, une seule fois, et s'annulent avec elle", async () => {
    const post = await createPost(awa, "x");
    const love = (m: Member) => m.db.from("reactions").insert({ post_id: post, user_id: m.id, type: "love" });
    await love(issa);
    await love(awa); // sa propre réaction ne prévient personne
    await issa.db.from("reactions").update({ type: "wow" }).eq("post_id", post);
    expect(await types(awa)).toEqual(["reaction"]);
    expect(await types(issa)).toEqual([]);
    await issa.db.from("reactions").delete().eq("post_id", post);
    expect(await types(awa)).toEqual([]);
  });
  it("distinguent commentaire et réponse, et suivent le contenu", async () => {
    const post = await createPost(awa, "x");
    const root = await comment(issa, post);
    const answer = await comment(lina, post, root);
    expect(await types(awa)).toEqual(["comment", "comment"]);
    expect(await types(issa)).toEqual(["reply"]);
    await comment(issa, post, await comment(awa, post));
    expect(await types(awa)).toEqual(["comment", "comment", "reply"]);
    await admin.from("comments").update({ removed_at: new Date().toISOString() }).eq("id", answer);
    expect(await types(issa)).toEqual([]);
    await awa.db.from("posts").delete().eq("id", post);
    expect(await types(awa)).toEqual([]);
  });
  it("suivent un abonnement, public ou privé", async () => {
    await follow(issa, awa);
    expect(await types(awa)).toEqual(["follow"]);
    await issa.db.from("follows").delete().eq("following_id", awa.id);
    expect(await types(awa)).toEqual([]);
    await awa.db.from("profiles").update({ is_private: true }).eq("id", awa.id);
    await follow(issa, awa);
    expect(await types(awa)).toEqual(["follow_request"]);
    await awa.db.from("follows").update({ status: "accepted" }).eq("follower_id", issa.id);
    expect([await types(awa), await types(issa)]).toEqual([[], ["follow_accepted"]]);
  });
  it("masquent une personne bloquée ou suspendue", async () => {
    const post = await createPost(awa, "x");
    await comment(issa, post);
    await comment(lina, post);
    await awa.db.from("blocks").insert({ blocker_id: awa.id, blocked_id: issa.id });
    expect(await types(awa)).toEqual(["comment"]);
    await admin.from("suspensions").insert({ user_id: lina.id, reason: "spam" });
    expect(await types(awa)).toEqual([]);
  });
  it("ne peuvent être ni fabriquées, ni lues, ni modifiées par un autre", async () => {
    await follow(issa, awa);
    expect((await issa.db.from("notifications").insert({ user_id: awa.id, actor_id: issa.id, type: "follow" })).error).not.toBeNull();
    expect((await issa.db.from("notifications").select("id")).data).toEqual([]);
    const now = new Date().toISOString();
    expect((await issa.db.from("notifications").update({ read_at: now }).eq("user_id", awa.id).select("id")).data).toEqual([]);
    expect((await awa.db.from("notifications").update({ type: "reply" }).eq("user_id", awa.id)).error).not.toBeNull();
    expect((await awa.db.from("notifications").update({ read_at: now }).eq("user_id", awa.id).select("read_at")).data).toHaveLength(1);
  });
  it("n'empêchent pas de supprimer un compte", async () => {
    const post = await createPost(awa, "x");
    await comment(issa, post);
    await follow(issa, awa);
    await issa.db.from("saves").insert({ user_id: issa.id, post_id: post });
    expect((await issa.db.rpc("delete_my_account")).error).toBeNull();
    expect(await types(awa)).toEqual([]);
    expect((await awa.db.rpc("delete_my_account")).error).toBeNull();
  });
});
