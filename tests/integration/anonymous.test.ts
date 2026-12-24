import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, createMember, createPost, visitor, type Member } from "../helpers";

let awa: Member, issa: Member, lea: Member, modo: Member;
beforeAll(async () => {
  [awa, issa, lea, modo] = await Promise.all(["awa", "issa", "lea", "modo"].map((n) => createMember(n)) as [Promise<Member>, Promise<Member>, Promise<Member>, Promise<Member>]);
  await admin.from("user_roles").insert({ user_id: modo.id, role: "moderator" });
});

const write = async (m: Member, post: string, body: string) => (await m.db.rpc("send_anonymous", { p_post: post, p_body: body })).error?.message;
const inbox = async (m: Member, post: string) => (await m.db.from("anonymous_messages").select("id,body").eq("post_id", post).order("created_at")).data!;
const accepts = async (m: Member, post: string) => (await m.db.from("posts").select("accepts_anonymous").eq("id", post).single()).data!.accepts_anonymous;

describe("messages anonymes", () => {
  it("arrive à l'auteur seul, sans que l'expéditeur puisse être retrouvé", async () => {
    const post = await createPost(awa, "Dites-moi tout");
    expect([await accepts(issa, post), await accepts(awa, post)]).toEqual([true, false]);
    expect(await write(issa, post, "  Bravo  ")).toBeUndefined();
    expect((await inbox(awa, post)).map((m) => m.body)).toEqual(["Bravo"]);
    expect([await inbox(issa, post), await inbox(lea, post)]).toEqual([[], []]);
    expect((await awa.db.from("anonymous_messages").select("sender_id")).error?.code).toBe("42501");
    expect((await awa.db.from("anonymous_messages").select("id").eq("sender_id", issa.id)).error?.code).toBe("42501");
    expect((await awa.db.from("anonymous_messages").select("*")).error?.code).toBe("42501");
    const { data: alerts } = await awa.db.from("notifications").select("type,actor_id").eq("post_id", post);
    expect(alerts).toEqual([{ type: "anonymous", actor_id: null }]);
    expect((await issa.db.rpc("my_anonymous_sent")).data).toMatchObject([{ body: "Bravo" }]);
    expect((await awa.db.rpc("my_anonymous_sent")).data).toEqual([]);
  });
  it("respecte le réglage, la visibilité, les blocages et les limites", async () => {
    const [open, hidden] = await Promise.all([createPost(awa, "Ouvert"), createPost(awa, "Abonnés", "followers")]);
    expect(await write(awa, open, "à moi-même")).toBe("no_anonymous");
    expect(await write(lea, hidden, "invisible")).toBe("no_anonymous");
    expect(await write(lea, randomUUID(), "rien")).toBe("no_anonymous");
    expect((await visitor().rpc("send_anonymous", { p_post: open, p_body: "x" })).error).not.toBeNull();
    expect((await lea.db.from("anonymous_messages").insert({ post_id: open, recipient_id: awa.id, sender_id: issa.id, body: "x" })).error?.code).toBe("42501");
    expect(await write(lea, open, "   ")).toBeDefined();
    for (let i = 0; i < 3; i++) expect(await write(lea, open, `message ${i}`)).toBeUndefined();
    expect(await write(lea, open, "un de trop")).toBe("anonymous_limit");
    await awa.db.from("profile_private").update({ anonymous_messages: false }).eq("user_id", awa.id);
    expect(await accepts(issa, open)).toBe(false);
    expect(await write(issa, open, "coupé")).toBe("no_anonymous");
    await awa.db.from("profile_private").update({ anonymous_messages: true }).eq("user_id", awa.id);
  });
  it("le destinataire bloque sans connaître le nom, supprime et signale", async () => {
    const [first, second] = await Promise.all([createPost(awa, "Un"), createPost(awa, "Deux")]);
    const rude = await createMember("rude");
    await write(rude, first, "Message méchant");
    const [message] = await inbox(awa, first);
    expect((await issa.db.rpc("block_anonymous", { p_id: message!.id })).error?.message).toBe("content_gone");
    expect((await awa.db.rpc("block_anonymous", { p_id: message!.id })).error).toBeNull();
    expect(await write(rude, second, "Encore")).toBeUndefined(); // il ne sait pas qu'il est bloqué
    expect(await inbox(awa, second)).toEqual([]);

    expect((await issa.db.from("reports").insert({ reporter_id: issa.id, anonymous_id: message!.id, reason: "harassment" })).error).not.toBeNull();
    expect((await awa.db.from("reports").insert({ reporter_id: awa.id, anonymous_id: message!.id, reason: "harassment" })).error).toBeNull();
    const { data } = await modo.db.rpc("moderation_overview");
    const item = data.queue.find((r: { id: string }) => r.id === message!.id);
    expect(item).toMatchObject({ kind: "anonymous", body: "Message méchant", author: { id: rude.id } });
    expect((await modo.db.rpc("moderate", { p_kind: "anonymous", p_id: message!.id, p_action: "remove", p_reason: "harassment" })).error).toBeNull();
    expect(await inbox(awa, first)).toEqual([]);
    expect((await modo.db.rpc("moderate", { p_kind: "anonymous", p_id: message!.id, p_action: "restore" })).error).toBeNull();
    expect(await inbox(awa, first)).toHaveLength(1);
    await issa.db.from("anonymous_messages").delete().eq("id", message!.id);
    expect(await inbox(awa, first)).toHaveLength(1);
    await awa.db.from("anonymous_messages").delete().eq("id", message!.id);
    expect(await inbox(awa, first)).toEqual([]);
  });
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
