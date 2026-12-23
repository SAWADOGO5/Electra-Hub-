import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, createMember, createPost, visitor, type Member } from "../helpers";

let awa: Member, issa: Member, lea: Member, modo: Member;
beforeAll(async () => {
  [awa, issa, lea, modo] = await Promise.all(["awa", "issa", "lea", "modo"].map((n) => createMember(n)) as [Promise<Member>, Promise<Member>, Promise<Member>, Promise<Member>]);
  await admin.from("user_roles").insert({ user_id: modo.id, role: "moderator" });
  await issa.db.from("follows").insert({ follower_id: issa.id, following_id: awa.id });
});

async function upload(m: Member, type: "webm" | "webp") {
  const path = `${m.id}/${randomUUID()}.${type}`;
  const { error } = await m.db.storage.from("post-media").upload(path, new Blob([new Uint8Array([1])], { type: type === "webm" ? "audio/webm" : "image/webp" }));
  expect(error).toBeNull();
  return path;
}
const canOpen = async (m: Member, path: string) => !(await m.db.storage.from("post-media").download(path)).error;
const reported = async (kind: string, id: string) =>
  ((await modo.db.rpc("moderation_overview")).data as { queue: { kind: string; id: string; body: string; author: { id: string }; media: { path: string }[] }[] }).queue.find((r) => r.kind === kind && r.id === id);

describe("commentaires vocaux", () => {
  const say = (m: Member, post: string, path: string | null, more = {}) =>
    m.db.from("comments").insert({ post_id: post, author_id: m.id, media_path: path, media_seconds: path ? 5 : null, ...more }).select("id").single();
  it("un vocal remplace le texte, avec son propre fichier", async () => {
    const post = await createPost(awa, "Donnez votre avis");
    const mine = await upload(issa, "webm");
    expect((await say(issa, post, null)).error).not.toBeNull();
    expect((await say(issa, post, mine, { body: "et du texte" })).error).not.toBeNull();
    expect((await say(issa, post, mine, { media_seconds: 61 })).error).not.toBeNull();
    expect((await say(issa, post, await upload(lea, "webm"))).error?.message).toBe("invalid_media");
    expect((await say(issa, post, await upload(issa, "webp"))).error?.message).toBe("invalid_media");
    expect((await say(issa, post, `${issa.id}/${randomUUID()}.webm`)).error?.message).toBe("invalid_media");
    expect(await canOpen(awa, mine)).toBe(false);
    const { data, error } = await say(issa, post, mine);
    expect(error).toBeNull();
    expect(await canOpen(awa, mine)).toBe(true);
    expect((await awa.db.from("notifications").select("type").eq("comment_id", data!.id)).data).toEqual([{ type: "comment" }]);
    expect((await issa.db.from("comments").delete().eq("id", data!.id)).error).toBeNull();
    expect(await canOpen(awa, mine)).toBe(false);
  });
  it("s'écoute seulement par qui voit la publication, et par la modération après signalement", async () => {
    const post = await createPost(awa, "Pour mes abonnés", "followers");
    const path = await upload(issa, "webm");
    const { data } = await say(issa, post, path);
    expect([await canOpen(awa, path), await canOpen(lea, path), await canOpen(modo, path)]).toEqual([true, false, false]);
    await awa.db.from("reports").insert({ reporter_id: awa.id, comment_id: data!.id, reason: "hate" });
    expect(await canOpen(modo, path)).toBe(true);
    expect((await reported("comment", data!.id))!.media.map((m) => m.path)).toEqual([path]);
  });
});

describe("stories", () => {
  const tell = async (m: Member, body: string, more = {}) => {
    const { data, error } = await m.db.rpc("create_story", { p_body: body, p_visibility: "public", ...more });
    return { id: data as string, error: error?.message };
  };
  const sees = async (m: Member, id: string) => (await m.db.from("stories").select("id").eq("id", id)).data!.length === 1;
  const expire = (id: string) => admin.from("stories").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", id);

  it("texte ou photo, avec ses propres fichiers seulement", async () => {
    const m = await createMember("conte");
    const media = async (path: string) => ({ p_media: { path, width: 10, height: 20 } });
    expect((await tell(m, "  ")).error).toBe("empty_post");
    expect((await tell(m, "x".repeat(301))).error).toBeTruthy();
    expect((await tell(m, "Secret", { p_visibility: "private" })).error).toBeTruthy();
    expect((await tell(m, "Rose", { p_color: "rose" })).error).toBeTruthy();
    expect((await tell(m, "", await media(await upload(issa, "webp")))).error).toBe("invalid_media");
    expect((await tell(m, "", await media(await upload(m, "webm")))).error).toBe("invalid_media");
    const path = await upload(m, "webp");
    const { id, error } = await tell(m, "", await media(path));
    expect(error).toBeUndefined();
    expect(await canOpen(lea, path)).toBe(true);
    expect((await m.db.from("stories").insert({ author_id: m.id, visibility: "public", body: "x", color: "gold" })).error).not.toBeNull();
    expect((await m.db.from("stories").update({ expires_at: "2099-01-01" }).eq("id", id)).error).not.toBeNull();
    expect((await visitor().rpc("story_bar")).error).not.toBeNull();
  });
  it("respecte abonnés, blocages, compte privé et les 24 heures", async () => {
    const m = await createMember("cercle");
    await issa.db.from("follows").insert({ follower_id: issa.id, following_id: m.id });
    const circle = await tell(m, "Entre nous", { p_visibility: "followers" });
    const open = await tell(m, "Pour tous");
    expect([await sees(issa, circle.id), await sees(lea, circle.id), await sees(lea, open.id)]).toEqual([true, false, true]);
    await m.db.from("blocks").insert({ blocker_id: m.id, blocked_id: lea.id });
    expect(await sees(lea, open.id)).toBe(false);
    const path = await upload(m, "webp");
    const photo = await tell(m, "", { p_media: { path, width: 10, height: 10 } });
    expect(await canOpen(issa, path)).toBe(true);
    await expire(photo.id);
    expect([await sees(issa, photo.id), await sees(m, photo.id), await canOpen(issa, path)]).toEqual([false, false, false]);
  });
  it("l'auteur sait qui a vu, et personne d'autre", async () => {
    const m = await createMember("vue");
    const { id } = await tell(m, "Bonjour");
    const row = async (who: Member) => ((await who.db.rpc("story_bar")).data as { id: string; unseen: boolean }[]).find((a) => a.id === m.id);
    expect((await row(issa))?.unseen).toBe(true);
    for (const who of [issa, issa, lea, m]) expect((await who.db.rpc("see_story", { p_id: id })).error).toBeNull();
    expect((await row(issa))?.unseen).toBe(false);
    expect((await row(m))?.unseen).toBe(false);
    const viewers = async (who: Member) => (await who.db.from("story_views").select("viewer_id").eq("story_id", id)).data!.map((v) => v.viewer_id).sort();
    expect(await viewers(m)).toEqual([issa.id, lea.id].sort());
    expect(await viewers(issa)).toEqual([issa.id]);
    expect((await issa.db.from("story_views").insert({ story_id: id, viewer_id: lea.id })).error).not.toBeNull();
    // Une story invisible ne se marque pas comme vue.
    const hidden = await tell(m, "Abonnés", { p_visibility: "followers" });
    await lea.db.rpc("see_story", { p_id: hidden.id });
    expect((await m.db.from("story_views").select("viewer_id").eq("story_id", hidden.id)).data).toEqual([]);
  });
  it("seul l'auteur supprime ; un compte suspendu ne publie pas", async () => {
    const m = await createMember("fin");
    const { id } = await tell(m, "À supprimer");
    expect((await issa.db.from("stories").delete().eq("id", id).select("id")).data).toEqual([]);
    expect((await m.db.from("stories").delete().eq("id", id).select("id")).data).toHaveLength(1);
    await admin.from("suspensions").insert({ user_id: m.id, reason: "spam" });
    expect((await tell(m, "Encore")).error).toBe("suspended");
  });
  it("signalement, retrait et rétablissement", async () => {
    const path = await upload(awa, "webp");
    const { id } = await tell(awa, "Douteuse", { p_media: { path, width: 10, height: 10 } });
    const report = (m: Member) => m.db.from("reports").insert({ reporter_id: m.id, story_id: id, reason: "hate" });
    expect((await report(awa)).error).not.toBeNull();
    expect((await report(issa)).error).toBeNull();
    expect(await reported("story", id)).toMatchObject({ body: "Douteuse", author: { id: awa.id }, media: [{ path }] });
    const act = (p_action: string, who = modo) => who.db.rpc("moderate", { p_kind: "story", p_id: id, p_action, p_reason: "hate" });
    expect((await act("remove", lea)).error).not.toBeNull();
    // Même passée, une story signalée reste jugeable.
    expect((await act("remove")).error).toBeNull();
    expect([await sees(issa, id), await sees(awa, id)]).toEqual([false, true]);
    expect((await act("restore")).error).toBeNull();
    expect(await sees(issa, id)).toBe(true);
  });
  it("le nettoyage est réservé à VELORA", async () => {
    expect((await awa.db.rpc("media_cleanup", { p_secret: "0".repeat(64) })).error?.code).toBe("42501");
    expect((await admin.rpc("media_cleanup", { p_secret: "0".repeat(64) })).error?.message).toBe("forbidden");
  });
});
