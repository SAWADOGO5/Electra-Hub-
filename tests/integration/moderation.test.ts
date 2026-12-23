import { beforeAll, describe, expect, it } from "vitest";
import { admin, createMember, createPost, type Member } from "../helpers";

let chef: Member, awa: Member, issa: Member;
type Item = { id: string; kind: string; body: string; reasons: string[]; media: { path: string }[] };

const role = async (m: Member, name: "admin" | "moderator") => {
  const { error } = await admin.from("user_roles").insert({ user_id: m.id, role: name });
  if (error) throw error;
};
const report = (by: Member, target: Record<string, string>, reason = "spam") =>
  by.db.from("reports").insert({ reporter_id: by.id, reason, ...target });
const moderate = (by: Member, p_kind: string, p_id: string, p_action: string, extra = {}) =>
  by.db.rpc("moderate", { p_kind, p_id, p_action, p_reason: "spam", ...extra });
const queued = async (id: string) =>
  ((await chef.db.rpc("moderation_overview")).data.queue as Item[]).find((i) => i.id === id);
const sees = async (m: Member, table: string, id: string) =>
  ((await m.db.from(table).select("id").eq("id", id)).data ?? []).length === 1;

beforeAll(async () => {
  [chef, awa, issa] = await Promise.all([createMember("chef"), createMember("awa"), createMember("issa")]);
  await role(chef, "admin");
});

describe("accès à la modération", () => {
  it("est refusé à un membre ordinaire", async () => {
    const post = await createPost(awa, "x");
    expect((await issa.db.rpc("moderation_overview")).error?.message).toBe("not_moderator");
    expect((await issa.db.rpc("moderation_count")).data).toBe(0);
    expect((await moderate(issa, "post", post, "remove")).error?.message).toBe("not_moderator");
    expect((await issa.db.from("posts").update({ removed_at: new Date().toISOString() }).eq("id", post)).error).not.toBeNull();
    expect((await awa.db.from("posts").update({ removed_at: null }).eq("id", post)).error).not.toBeNull();
    expect((await issa.db.from("suspensions").insert({ user_id: awa.id, reason: "spam" })).error).not.toBeNull();
    expect((await issa.db.from("reports").update({ outcome: "dismissed" }).eq("reporter_id", issa.id)).error).not.toBeNull();
  });
  it("ne montre que les contenus signalés", async () => {
    const moi = await createPost(awa, "journal intime", "private");
    expect(await sees(chef, "posts", moi)).toBe(false);
    expect(await queued(moi)).toBeUndefined();
    // On ne peut pas signaler ce que l'on ne voit pas, donc pas l'exposer non plus.
    expect((await report(issa, { post_id: moi })).error).not.toBeNull();
  });
  it("place la sécurité des enfants avant les contenus plus signalés", async () => {
    const [banal, urgent] = [await createPost(awa, "banal"), await createPost(awa, "urgent")];
    for (const by of [issa, chef]) expect((await report(by, { post_id: banal })).error).toBeNull();
    expect((await report(issa, { post_id: urgent }, "child_safety")).error).toBeNull();
    const ids = ((await chef.db.rpc("moderation_overview")).data.queue as Item[]).map((i) => i.id);
    expect(ids.indexOf(urgent)).toBeLessThan(ids.indexOf(banal));
    expect((await chef.db.rpc("moderate", { p_kind: "post", p_id: urgent, p_action: "remove", p_reason: "child_safety" })).error).toBeNull();
  });
  it("donne au modérateur la photo signalée, et elle seule", async () => {
    const file = async () => {
      const path = `${awa.id}/${crypto.randomUUID()}.webp`;
      await awa.db.storage.from("post-media").upload(path, new Blob([new Uint8Array([1])], { type: "image/webp" }));
      return { path, post: await createPost(awa, "photo", "followers", [{ path, width: 1, height: 1 }]) };
    };
    const [a, b] = [await file(), await file()];
    await issa.db.from("follows").insert({ follower_id: issa.id, following_id: awa.id });
    expect((await report(issa, { post_id: a.post })).error).toBeNull();
    expect((await queued(a.post))?.media[0]?.path).toBe(a.path);
    const read = async (m: Member, path: string) => (await m.db.storage.from("post-media").download(path)).error === null;
    expect([await read(chef, a.path), await read(chef, b.path)]).toEqual([true, false]);
  });
});

describe("décisions", () => {
  it("retire puis rétablit une publication, sans fausser les compteurs", async () => {
    const auteur = await createMember("auteur");
    const post = await createPost(auteur, "à retirer");
    const count = async () => (await admin.from("profiles").select("posts_count").eq("id", auteur.id).single()).data?.posts_count;
    await report(issa, { post_id: post }, "scam");
    await report(awa, { post_id: post });
    expect((await queued(post))?.reasons.sort()).toEqual(["scam", "spam"]);
    expect((await moderate(chef, "post", post, "remove", { p_reason: null })).error?.message).toBe("invalid_action");
    expect((await moderate(chef, "post", post, "remove")).error).toBeNull();
    expect([await sees(issa, "posts", post), await sees(auteur, "posts", post), await count()]).toEqual([false, true, 0]);
    expect(await queued(post)).toBeUndefined();
    expect((await issa.db.from("reports").select("outcome").eq("post_id", post).single()).data?.outcome).toBe("removed");
    expect((await moderate(chef, "post", post, "restore")).error).toBeNull();
    expect([await sees(issa, "posts", post), await count()]).toEqual([true, 1]);
    await moderate(chef, "post", post, "remove");
    await auteur.db.from("posts").delete().eq("id", post);
    expect(await count()).toBe(0);
  });
  it("retire un commentaire et classe un signalement sans suite", async () => {
    const post = await createPost(awa, "sujet");
    const c = (await issa.db.from("comments").insert({ post_id: post, author_id: issa.id, body: "pénible" }).select("id").single()).data!.id;
    await report(awa, { comment_id: c });
    expect((await moderate(chef, "comment", c, "remove")).error).toBeNull();
    expect([await sees(awa, "comments", c), await sees(issa, "comments", c)]).toEqual([false, true]);
    expect((await admin.from("posts").select("comments_count").eq("id", post).single()).data?.comments_count).toBe(0);
    await report(issa, { post_id: post });
    expect((await moderate(chef, "post", post, "dismiss")).error).toBeNull();
    expect([await sees(issa, "posts", post), await queued(post)]).toEqual([true, undefined]);
  });
  it("suspend : invisible, incapable d'agir, mais libre de partir", async () => {
    const m = await createMember("suspendu");
    const post = await createPost(m, "arnaque");
    const autre = await createPost(m, "autre");
    const cible = await createPost(awa, "cible");
    await m.db.from("reactions").insert({ post_id: cible, user_id: m.id, type: "love" });
    await m.db.from("comments").insert({ post_id: cible, author_id: m.id, body: "coucou" });
    await report(issa, { post_id: post }, "scam");
    expect((await moderate(chef, "post", post, "suspend", { p_days: 7 })).error).toBeNull();
    expect([await sees(issa, "posts", autre), await sees(issa, "profiles", m.id)]).toEqual([false, false]);
    expect((await issa.db.from("comments").select("id").eq("post_id", cible)).data).toEqual([]);

    const refus = [
      await m.db.rpc("create_post", { p_body: "x", p_visibility: "public" }),
      await m.db.from("comments").insert({ post_id: cible, author_id: m.id, body: "x" }),
      await m.db.from("reactions").update({ type: "wow" }).eq("user_id", m.id),
      await m.db.from("follows").insert({ follower_id: m.id, following_id: awa.id }),
      await m.db.from("profiles").update({ bio: "x" }).eq("id", m.id),
      await report(m, { profile_id: awa.id }),
    ];
    expect(refus.map((r) => r.error?.message)).toEqual(Array(6).fill("suspended"));
    expect((await m.db.storage.from("post-media").upload(`${m.id}/x.webp`, new Blob(["x"], { type: "image/webp" }))).error).not.toBeNull();
    expect((await m.db.from("suspensions").select("reason")).data).toEqual([{ reason: "spam" }]);
    expect((await issa.db.from("suspensions").select("reason")).data).toEqual([]);

    await moderate(chef, "profile", m.id, "unsuspend");
    expect([await sees(issa, "posts", autre), await sees(issa, "posts", post)]).toEqual([true, false]);
    await moderate(chef, "profile", m.id, "suspend");
    expect((await m.db.rpc("delete_my_account")).error).toBeNull();
    expect((await admin.from("posts").select("reactions_count,comments_count").eq("id", cible).single()).data).toEqual({ reactions_count: 0, comments_count: 0 });
    // Le journal ne garde rien d'un compte effacé.
    const { history } = (await chef.db.rpc("moderation_overview")).data as { history: { target_id: string }[] };
    expect(history.some((h) => h.target_id === post)).toBe(false);
  });
  it("une suspension échue ne s'applique plus", async () => {
    const m = await createMember("echu");
    await moderate(chef, "profile", m.id, "suspend", { p_days: 1 });
    expect(await sees(issa, "profiles", m.id)).toBe(false);
    await admin.from("suspensions").update({ until: new Date(Date.now() - 1000).toISOString() }).eq("user_id", m.id);
    expect(await sees(issa, "profiles", m.id)).toBe(true);
    await createPost(m, "de retour");
  });
  it("protège l'administrateur et limite les modérateurs", async () => {
    const [m1, m2] = await Promise.all([createMember("modo"), createMember("modobis")]);
    await role(m1, "moderator");
    await role(m2, "moderator");
    expect((await moderate(m1, "profile", chef.id, "suspend")).error?.message).toBe("protected_member");
    expect((await moderate(m1, "profile", m2.id, "suspend")).error?.message).toBe("protected_member");
    expect((await moderate(chef, "profile", chef.id, "suspend")).error?.message).toBe("protected_member");
    expect((await m1.db.from("user_roles").insert({ user_id: m1.id, role: "admin" })).error).not.toBeNull();
    expect((await moderate(chef, "profile", m1.id, "suspend")).error).toBeNull();
    // Un modérateur suspendu perd ses pouvoirs.
    expect((await m1.db.rpc("moderation_overview")).error?.message).toBe("not_moderator");
  });
});
