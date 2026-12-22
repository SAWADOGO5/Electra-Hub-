import { beforeEach, describe, expect, it } from "vitest";
import { admin, createMember, type Member } from "../helpers";

let awa: Member, issa: Member, lina: Member, omar: Member;
beforeEach(async () => {
  [awa, issa, lina, omar] = await Promise.all([createMember("awa"), createMember("issa"), createMember("lina"), createMember("omar")]);
  // Issa et Lina suivent Awa ; Omar ne la connaît pas.
  await Promise.all([issa, lina].map((m) => m.db.from("follows").insert({ follower_id: m.id, following_id: awa.id })));
});

const create = async (members: Member[] = [issa, lina]) => {
  const { data, error } = await awa.db.rpc("create_group", { p_name: " Famille ", p_users: members.map((m) => m.id) });
  expect(error).toBeNull();
  return data as string;
};
const send = (m: Member, p_group: string, p_body: string, p_media: unknown = null) => m.db.rpc("send_group_message", { p_group, p_body, p_media });
const read = async (m: Member, group: string) =>
  ((await m.db.from("messages").select("body").eq("group_id", group).is("event", null).order("created_at")).data ?? []).map((r) => r.body as string);
const details = async (m: Member, p_id: string) => (await m.db.rpc("group_details", { p_id })).data;
const sync = (m: Member, p_id: string) => m.db.rpc("sync_group", { p_id, p_since: "2000-01-01" });
const unread = async (m: Member) => (await m.db.rpc("unread_conversations")).data as number;
const remove = (by: Member, p_id: string, m: Member) => by.db.rpc("remove_group_member", { p_id, p_user: m.id });
const message = (r: { error: { message: string } | null }) => r.error?.message;

describe("groupes", () => {
  it("on crée, on écrit, chacun lit ; les autres ne voient rien", async () => {
    const id = await create();
    expect(await unread(issa)).toBe(1);
    expect((await send(issa, id, "Bonjour")).error).toBeNull();
    expect(await read(lina, id)).toEqual(["Bonjour"]);
    expect(await read(omar, id)).toEqual([]);
    const news = (await sync(awa, id)).data;
    expect(news.can_write).toBe(true);
    expect(news.messages.map((m: { event: string | null; author: { username: string } }) => [m.event, m.author.username])).toEqual(
      expect.arrayContaining([["created", awa.username], ["joined", issa.username], ["joined", lina.username], [null, issa.username]]),
    );
    expect((await awa.db.rpc("my_groups")).data).toMatchObject([{ id, name: "Famille", unread: false, last: { body: "Bonjour", author: "issa Test" } }]);
    expect(message(await sync(omar, id))).toBe("content_gone");
    expect(message(await send(omar, id, "Faux"))).toBe("content_gone");
    expect(await details(omar, id)).toBeNull();
    for (const m of [awa, issa, omar]) {
      expect((await m.db.from("groups").select("*")).error).not.toBeNull();
      expect((await m.db.from("group_members").insert({ group_id: id, user_id: omar.id })).error).not.toBeNull();
      expect((await m.db.from("group_members").update({ is_admin: true }).eq("group_id", id)).error).not.toBeNull();
      expect((await m.db.from("messages").insert({ group_id: id, author_id: m.id, body: "faux" })).error).not.toBeNull();
    }
    expect((await issa.db.from("group_members").select("user_id")).data).toEqual([{ user_id: issa.id }]);
  });
  it("on n'ajoute pas un inconnu ni une personne bloquée", async () => {
    expect(message(await awa.db.rpc("create_group", { p_name: "X", p_users: [omar.id] }))).toBe("cannot_add");
    expect((await awa.db.rpc("my_groups")).data).toEqual([]);
    const names = async (p_id: string | null = null) => (await awa.db.rpc("group_candidates", { p_id })).data.map((p: { id: string }) => p.id).sort();
    expect(await names()).toEqual([issa.id, lina.id].sort());
    const id = await create([issa]);
    expect(await names(id)).toEqual([lina.id]);
    await lina.db.from("blocks").insert({ blocker_id: lina.id, blocked_id: awa.id });
    expect(await names(id)).toEqual([]);
    expect(message(await awa.db.rpc("add_group_members", { p_id: id, p_users: [lina.id] }))).toBe("cannot_add");
  });
  it("seuls les administrateurs règlent le groupe", async () => {
    const id = await create();
    const actions = (m: Member) =>
      Promise.all([
        m.db.rpc("update_group", { p_id: id, p_name: "Pirate", p_description: "", p_admins_only: false }),
        m.db.rpc("add_group_members", { p_id: id, p_users: [] }),
        m.db.rpc("set_group_admin", { p_id: id, p_user: m.id, p_admin: true }),
        m.db.rpc("set_group_link", { p_id: id, p_on: true }),
        m.db.rpc("set_group_photo", { p_id: id, p_path: `${m.id}/x.webp` }),
        remove(m, id, lina),
      ]);
    for (const r of await actions(issa)) expect(message(r)).toBe("group_admin_only");
    for (const r of await actions(omar)) expect(message(r)).toBe("content_gone");
    expect(message(await awa.db.rpc("set_group_admin", { p_id: id, p_user: awa.id, p_admin: false }))).toBe("last_admin");
    expect((await awa.db.rpc("update_group", { p_id: id, p_name: "Annonces", p_description: "Infos", p_admins_only: true })).error).toBeNull();
    expect(message(await send(issa, id, "Non"))).toBe("group_read_only");
    expect((await send(awa, id, "Oui")).error).toBeNull();
    expect((await sync(issa, id)).data.can_write).toBe(false);
    await awa.db.rpc("set_group_admin", { p_id: id, p_user: issa.id, p_admin: true });
    expect((await send(issa, id, "Oui")).error).toBeNull();
  });
  it("un nouveau ne voit pas le passé, un ancien ne voit plus la suite", async () => {
    const id = await create([issa]);
    await send(awa, id, "Avant");
    await awa.db.rpc("add_group_members", { p_id: id, p_users: [lina.id] });
    await send(awa, id, "Pendant");
    expect(await read(lina, id)).toEqual(["Pendant"]);
    expect((await remove(awa, id, issa)).error).toBeNull();
    await send(awa, id, "Après");
    expect(await read(issa, id)).toEqual([]);
    expect(message(await sync(issa, id))).toBe("content_gone");
    expect(await read(lina, id)).toEqual(["Pendant", "Après"]);
  });
  it("lien : adultes seulement, désactivable, fermé aux personnes retirées", async () => {
    const id = await create([issa]);
    expect((await details(issa, id)).invite_code).toBeNull();
    const code = (await awa.db.rpc("set_group_link", { p_id: id, p_on: true })).data as string;
    expect((await details(issa, id)).invite_code).toBeNull();
    const join = (m: Member, p_code = code) => m.db.rpc("join_group", { p_code });
    expect((await omar.db.rpc("group_by_link", { p_code: code })).data).toMatchObject({ name: "Famille", members: 2, member: false });
    await admin.from("profile_private").update({ birth_date: new Date(Date.now() - 15 * 366 * 864e5).toISOString().slice(0, 10) }).eq("user_id", lina.id);
    expect(message(await join(lina))).toBe("adults_only");
    expect((await join(omar)).data).toBe(id);
    await remove(awa, id, omar);
    expect((await omar.db.rpc("group_by_link", { p_code: code })).data).toBeNull();
    expect(message(await join(omar))).toBe("link_off");
    await awa.db.rpc("set_group_link", { p_id: id, p_on: false });
    expect(message(await join(omar, code))).toBe("link_off");
  });
  it("un blocage cache les messages entre les deux personnes seulement", async () => {
    const id = await create();
    await lina.db.from("blocks").insert({ blocker_id: lina.id, blocked_id: issa.id });
    await send(issa, id, "De Issa");
    await send(lina, id, "De Lina");
    expect(await read(lina, id)).toEqual(["De Lina"]);
    expect(await read(issa, id)).toEqual(["De Issa"]);
    expect(await read(awa, id)).toEqual(["De Issa", "De Lina"]);
    await admin.from("suspensions").insert({ user_id: issa.id, reason: "spam" });
    expect(message(await send(issa, id, "Encore"))).toBe("suspended");
    expect(await read(awa, id)).toEqual(["De Lina"]);
    expect(await details(issa, id)).toBeNull();
  });
  it("fichiers, suppression et signalement suivent les mêmes règles", async () => {
    const id = await create([issa]);
    const path = `${issa.id}/${crypto.randomUUID()}.webm`;
    await issa.db.storage.from("message-media").upload(path, new Blob([new Uint8Array([1])], { type: "audio/webm" }));
    const { data: sent } = await send(issa, id, "", { path, seconds: 3 });
    expect(message(await send(awa, id, "", { path, seconds: 3 }))).toBe("invalid_media");
    const file = async (m: Member) => (await m.db.storage.from("message-media").download(path)).error === null;
    expect([await file(awa), await file(omar)]).toEqual([true, false]);
    const event = (await awa.db.from("messages").select("id").eq("group_id", id).eq("event", "joined").single()).data!.id as string;
    const report = (m: Member, message_id: string) => m.db.from("reports").insert({ reporter_id: m.id, message_id, reason: "harassment" });
    expect((await report(awa, event)).error).not.toBeNull();
    expect(message(await issa.db.rpc("delete_message", { p_id: event }))).toBe("content_gone");
    expect((await report(omar, sent.id)).error).not.toBeNull();
    expect((await report(awa, sent.id)).error).toBeNull();
    await admin.from("user_roles").insert({ user_id: omar.id, role: "moderator" });
    expect((await omar.db.rpc("moderation_overview")).data.queue.some((q: { id: string }) => q.id === sent.id)).toBe(true);
    expect([await file(omar), (await read(omar, id)).length]).toEqual([true, 0]);
    expect((await issa.db.rpc("delete_message", { p_id: sent.id })).data).toBe(path);
    expect(await file(awa)).toBe(false);
  });
  it("sourdine : la pastille n'augmente pas", async () => {
    const id = await create([issa]);
    await sync(issa, id);
    expect(await unread(issa)).toBe(0);
    await send(awa, id, "Un");
    expect(await unread(issa)).toBe(1);
    await issa.db.rpc("mute_group", { p_id: id, p_muted: true });
    expect(await unread(issa)).toBe(0);
    expect((await issa.db.rpc("my_groups")).data[0]).toMatchObject({ unread: true, muted: true });
    expect((await details(awa, id)).muted).toBe(false);
  });
  it("le groupe garde un administrateur, même si un compte est supprimé, puis disparaît vide", async () => {
    const id = await create();
    const path = `${awa.id}/${crypto.randomUUID()}.webp`;
    await awa.db.storage.from("profile-images").upload(path, new Blob([new Uint8Array([1])], { type: "image/webp" }));
    expect((await awa.db.rpc("set_group_photo", { p_id: id, p_path: path })).error).toBeNull();
    expect((await awa.db.rpc("delete_my_account")).error).toBeNull();
    const left = await details(issa, id);
    expect(left.photo_path).toBeNull();
    expect(left.members).toHaveLength(2);
    expect(left.members.filter((m: { admin: boolean }) => m.admin)).toHaveLength(1);
    expect((await remove(issa, id, issa)).error).toBeNull();
    expect((await details(lina, id)).admin).toBe(true);
    expect((await remove(lina, id, lina)).error).toBeNull();
    expect((await admin.from("groups").select("id").eq("id", id)).data).toEqual([]);
  });
});

describe("numéro de téléphone", () => {
  const phone = () => `+2267${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  const find = async (m: Member, p_phone: string) => ((await m.db.rpc("find_by_phone", { p_phone })).data ?? []).map((p: { id: string }) => p.id);
  it("se trouve seulement avec le numéro exact, sans jamais s'afficher", async () => {
    const number = phone();
    expect((await awa.db.rpc("set_phone", { p_phone: "70 12" })).error).not.toBeNull();
    expect((await awa.db.rpc("set_phone", { p_phone: number })).error).toBeNull();
    const { data } = await omar.db.rpc("find_by_phone", { p_phone: number });
    expect(data).toMatchObject([{ id: awa.id }]);
    expect(JSON.stringify(data)).not.toContain(number);
    expect(await find(awa, number)).toEqual([]);
    for (const guess of [number.slice(0, -1), "%", "", number.slice(4)]) expect(await find(omar, guess)).toEqual([]);
    expect((await omar.db.from("profile_private").select("phone").eq("user_id", awa.id)).data).toEqual([]);
    expect((await awa.db.from("profile_private").update({ phone: phone() }).eq("user_id", awa.id)).error).not.toBeNull();
    await awa.db.from("blocks").insert({ blocker_id: awa.id, blocked_id: omar.id });
    expect(await find(omar, number)).toEqual([]);
    expect(await find(issa, number)).toEqual([awa.id]);
    await awa.db.rpc("set_phone", { p_phone: null });
    expect(await find(issa, number)).toEqual([]);
  });
  it("est réservé aux adultes et limite les recherches", async () => {
    await admin.from("profile_private").update({ birth_date: new Date(Date.now() - 15 * 366 * 864e5).toISOString().slice(0, 10) }).eq("user_id", lina.id);
    expect(message(await lina.db.rpc("set_phone", { p_phone: phone() }))).toBe("adults_only");
    const tries = await Promise.all(Array.from({ length: 41 }, () => omar.db.rpc("find_by_phone", { p_phone: phone() })));
    expect(tries.filter((t) => message(t) === "rate_limited")).toHaveLength(1);
  });
});
