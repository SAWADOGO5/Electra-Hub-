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
});
