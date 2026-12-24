import { beforeAll, describe, expect, it } from "vitest";
import { createMember, createPost, visitor, type Member } from "../helpers";

let awa: Member, issa: Member, lea: Member;
beforeAll(async () => {
  [awa, issa, lea] = await Promise.all(["awa", "issa", "lea"].map((n) => createMember(n)) as [Promise<Member>, Promise<Member>, Promise<Member>]);
});

describe("statistiques", () => {
  it("compte chaque personne une fois ; seul l'auteur lit les nombres", async () => {
    const [open, hidden] = await Promise.all([createPost(awa, "À voir"), createPost(awa, "Pour moi", "private")]);
    const see = (m: Member) => m.db.rpc("record_post_views", { p_ids: [open, hidden] });
    for (const m of [issa, issa, lea, awa]) expect((await see(m)).error).toBeNull();
    await issa.db.from("saves").insert({ user_id: issa.id, post_id: open });
    await lea.db.from("reactions").insert({ user_id: lea.id, post_id: open, type: "like" });
    const stats = async (m: Member, id: string) => (await m.db.rpc("post_stats", { p_id: id })).data;
    expect(await stats(awa, open)).toEqual({ views: 2, reactions: 1, comments: 0, shares: 0, saves: 1 });
    expect(await stats(awa, hidden)).toMatchObject({ views: 0 });
    expect(await stats(issa, open)).toBeNull();
    expect((await awa.db.from("post_views").select("viewer_id").eq("post_id", open)).data).toEqual([]);
    expect((await issa.db.from("post_views").insert({ post_id: open, viewer_id: lea.id })).error?.code).toBe("42501");
    expect((await visitor().rpc("record_post_views", { p_ids: [open] })).error).not.toBeNull();
  });
  it("le tableau additionne ses publications, à part pour chaque page, sans rien montrer aux autres", async () => {
    const zoe = await createMember("zoe");
    const page = (await zoe.db.from("pages").insert({ owner_id: zoe.id, name: "Atelier", category: "shop" }).select("id").single()).data!.id as string;
    const [a, b] = [await createPost(zoe, "Un"), await createPost(zoe, "Deux")];
    const c = (await zoe.db.rpc("create_post", { p_body: "Page", p_visibility: "public", p_page: page })).data as string;
    await issa.db.rpc("record_post_views", { p_ids: [a, b, c] });
    await lea.db.rpc("record_post_views", { p_ids: [a] });
    await lea.db.from("reactions").insert({ user_id: lea.id, post_id: a, type: "like" });
    await lea.db.from("follows").insert({ follower_id: lea.id, following_id: zoe.id });
    await issa.db.from("page_followers").insert({ page_id: page, user_id: issa.id });
    const stats = async (m: Member, args = {}) => (await m.db.rpc("my_stats", args)).data;
    expect(await stats(zoe)).toMatchObject({ people: 2, views: 3, posts: 2, reactions: 1, followers: 1, new_followers: 1, saves: 0, recent: [{ body: "Deux", views: 1 }, { body: "Un", views: 2, reactions: 1 }] });
    expect(await stats(zoe, { p_page: page })).toMatchObject({ people: 1, views: 1, posts: 1, followers: 1, new_followers: 1, recent: [{ body: "Page" }] });
    expect(await stats(issa, { p_page: page })).toBeNull();
    await zoe.db.rpc("trash_post", { p_id: a, p_trashed: true });
    expect(await stats(zoe)).toMatchObject({ people: 1, posts: 1, reactions: 0 });
    expect((await visitor().rpc("my_stats")).error).not.toBeNull();
  });
});
