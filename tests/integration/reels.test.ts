import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, createMember, createPost, type Member } from "../helpers";

let awa: Member, issa: Member, lea: Member, modo: Member;
beforeAll(async () => {
  [awa, issa, lea, modo] = (await Promise.all(["awa", "issa", "lea", "modo"].map((n) => createMember(n)))) as [Member, Member, Member, Member];
  await admin.from("user_roles").insert({ user_id: modo.id, role: "moderator" });
  await issa.db.from("follows").insert({ follower_id: issa.id, following_id: awa.id });
});

const put = (m: Member, bucket: "post-media" | "post-videos", path: string) =>
  m.db.storage.from(bucket).upload(path, new Blob([new Uint8Array([1])], { type: bucket === "post-videos" ? "video/mp4" : "image/jpeg" }));
async function files(m: Member) {
  const [path, video] = [`${m.id}/${randomUUID()}.jpg`, `${m.id}/${randomUUID()}.mp4`];
  expect((await put(m, "post-media", path)).error).toBeNull();
  expect((await put(m, "post-videos", video)).error).toBeNull();
  return { path, width: 540, height: 960, video, seconds: 12 };
}
const publish = (m: Member, media: unknown[], more = {}) => m.db.rpc("create_post", { p_body: "", p_visibility: "public", p_media: media, ...more });
const canWatch = async (m: Member, path: string) => !(await m.db.storage.from("post-videos").createSignedUrl(path, 60)).error;
const reels = async (m: Member) => ((await m.db.rpc("feed", { p_mode: "reels", p_limit: 30 }).select("id")).data as { id: string }[]).map((r) => r.id);

describe("réels", () => {
  it("une seule vidéo, à soi, d'une minute au plus", async () => {
    const mine = await files(awa);
    const other = await files(issa);
    for (const bad of [[{ ...mine, video: other.video }], [{ ...mine, video: `${awa.id}/${randomUUID()}.mp4` }], [{ ...mine, video: mine.path }], [{ ...mine, video: null }], [mine, { ...mine, path: (await files(awa)).path }]])
      expect((await publish(awa, bad)).error?.message).toBe("invalid_media");
    for (const seconds of [0, 61, null]) expect((await publish(awa, [{ ...mine, seconds }])).error).not.toBeNull();
    const { data: id, error } = await publish(awa, [mine]);
    expect(error).toBeNull();
    expect((await publish(awa, [{ ...mine, path: (await files(awa)).path }])).error?.message).toBe("invalid_media");
    expect((await issa.db.from("post_media").select("path,video_path,video_seconds").eq("post_id", id)).data).toEqual([{ path: mine.path, video_path: mine.video, video_seconds: 12 }]);
    const text = await createPost(awa, "Sans vidéo");
    const list = await reels(lea);
    expect(list).toContain(id);
    expect(list).not.toContain(text);
  });
  it("la vidéo suit la visibilité de la publication", async () => {
    const mine = await files(awa);
    expect([await canWatch(awa, mine.video), await canWatch(issa, mine.video)]).toEqual([true, false]);
    const { data: id } = await publish(awa, [mine], { p_visibility: "followers" });
    const who = async () => [await canWatch(issa, mine.video), await canWatch(lea, mine.video), await canWatch(modo, mine.video)];
    expect(await who()).toEqual([true, false, false]);
    expect(await reels(issa)).toContain(id);
    expect(await reels(lea)).not.toContain(id);
    await issa.db.from("reports").insert({ reporter_id: issa.id, post_id: id, reason: "nudity" });
    expect(await who()).toEqual([true, false, true]);
    const item = ((await modo.db.rpc("moderation_overview")).data as { queue: { id: string; media: { path: string; width: number }[] }[] }).queue.find((q) => q.id === id);
    expect(item!.media).toContainEqual(expect.objectContaining({ path: mine.video, width: 540 }));
    await awa.db.rpc("trash_post", { p_id: id, p_trashed: true });
    expect((await who()).slice(0, 2)).toEqual([false, false]);
    expect(await reels(awa)).not.toContain(id);
  });
  it("le texte se modifie, la vidéo non", async () => {
    const mine = await files(awa);
    const { data: id } = await publish(awa, [mine]);
    const edit = (more = {}) => awa.db.rpc("edit_post", { p_id: id, p_body: "Nouveau texte", p_visibility: "public", p_comments: "everyone", ...more });
    expect((await edit({ p_media: [] })).error?.message).toBe("invalid_media");
    expect((await edit()).error).toBeNull();
    expect(await canWatch(lea, mine.video)).toBe(true);
  });
  it("dix vidéos par jour, et rien pour un compte suspendu", async () => {
    const m = await createMember("vite");
    const send = () => put(m, "post-videos", `${m.id}/${randomUUID()}.mp4`);
    expect((await put(m, "post-videos", `${awa.id}/${randomUUID()}.mp4`)).error).not.toBeNull();
    for (let i = 0; i < 10; i++) expect((await send()).error).toBeNull();
    expect((await send()).error).not.toBeNull();
    const banned = await createMember("exclu");
    await admin.from("suspensions").insert({ user_id: banned.id, reason: "spam" });
    expect((await put(banned, "post-videos", `${banned.id}/${randomUUID()}.mp4`)).error).not.toBeNull();
  });
});
