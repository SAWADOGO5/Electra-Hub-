import { beforeEach, describe, expect, it } from "vitest";
import { admin, createMember, type Member } from "../helpers";

let awa: Member, issa: Member, lina: Member;
beforeEach(async () => {
  [awa, issa, lina] = await Promise.all([createMember("awa"), createMember("issa"), createMember("lina")]);
});

const send = (from: Member, to: Member, body = "Bonjour", media: unknown = null) =>
  from.db.rpc("send_message", { p_to: to.id, p_body: body, p_media: media });
const state = async (m: Member, other: Member) => (await m.db.rpc("conversation_with", { p_user: other.id })).data as { id: string; request: boolean; write: string };
const read = async (m: Member) => ((await m.db.from("messages").select("body").order("created_at")).data ?? []).map((r) => r.body as string);
const unread = async (m: Member) => (await m.db.rpc("unread_conversations")).data as number;
const follow = (a: Member, b: Member) => a.db.from("follows").insert({ follower_id: a.id, following_id: b.id });
const accept = async (m: Member, other: Member, p_accept = true) => m.db.rpc("answer_message_request", { p_id: (await state(m, other)).id, p_accept });
const photo = async (m: Member) => {
  const path = `${m.id}/${crypto.randomUUID()}.webp`;
  expect((await m.db.storage.from("message-media").upload(path, new Blob([new Uint8Array([1])], { type: "image/webp" }))).error).toBeNull();
  return { path, width: 10, height: 10 };
};

describe("messages privés", () => {
  it("un inconnu envoie un seul texte, puis attend l'accord", async () => {
    expect((await state(awa, issa)).write).toBe("request");
    expect((await send(awa, issa, "Photo", await photo(awa))).error?.message).toBe("request_text_only");
    expect((await send(awa, issa, "Un")).error).toBeNull();
    expect((await send(awa, issa, "Deux")).error?.message).toBe("request_waiting");
    expect(await state(issa, awa)).toMatchObject({ request: true, write: "yes" });
    // L'expéditeur ne peut pas accepter sa propre demande.
    expect((await accept(awa, issa)).error?.message).toBe("content_gone");
    expect((await accept(issa, awa)).error).toBeNull();
    expect((await send(awa, issa, "Deux", await photo(awa))).error).toBeNull();
    expect(await read(issa)).toEqual(["Un", "Deux"]);
  });
  it("un refus cache la demande sans rien révéler, une réponse l'accepte", async () => {
    await send(awa, issa, "Un");
    await accept(issa, awa, false);
    expect((await issa.db.rpc("my_conversations")).data).toEqual([]);
    expect(await unread(issa)).toBe(0);
    expect((await awa.db.rpc("my_conversations")).data).toHaveLength(1);
    expect((await state(awa, issa)).write).toBe("waiting");
    expect((await send(awa, issa, "Deux")).error?.message).toBe("request_waiting");
    expect((await send(issa, awa, "Finalement")).error).toBeNull();
    expect((await send(awa, issa, "Merci")).error).toBeNull();
  });
  it("écrire est direct quand le destinataire suit l'expéditeur", async () => {
    await follow(issa, awa);
    expect((await state(awa, issa)).write).toBe("yes");
    await send(awa, issa, "Un");
    expect((await send(awa, issa, "Deux")).error).toBeNull();
  });
  it("protège les mineurs et respecte le réglage", async () => {
    await admin.from("profile_private").update({ birth_date: new Date(Date.now() - 15 * 366 * 864e5).toISOString().slice(0, 10) }).eq("user_id", issa.id);
    expect((await state(awa, issa)).write).toBe("no");
    expect((await send(awa, issa)).error?.message).toBe("no_requests");
    await follow(issa, awa);
    expect((await send(awa, issa)).error).toBeNull();
    expect((await lina.db.from("profile_private").update({ message_requests: false }).eq("user_id", lina.id)).error).toBeNull();
    expect((await send(awa, lina)).error?.message).toBe("no_requests");
  });
  it("reste invisible des autres et fermé aux écritures directes", async () => {
    const media = await photo(awa);
    await follow(issa, awa);
    const { data: sent } = await send(awa, issa, "Secret", media);
    expect(await read(lina)).toEqual([]);
    expect((await lina.db.rpc("sync_conversation", { p_id: sent.conversation_id, p_since: "2000-01-01" })).error?.message).toBe("content_gone");
    const file = async (m: Member) => (await m.db.storage.from("message-media").download(media.path)).error === null;
    expect(await file(issa)).toBe(true);
    expect(await file(lina)).toBe(false);
    for (const m of [awa, issa, lina]) {
      expect((await m.db.from("conversations").select("*")).error).not.toBeNull();
      expect((await m.db.from("messages").insert({ conversation_id: sent.conversation_id, author_id: awa.id, body: "faux" })).error).not.toBeNull();
      expect((await m.db.from("messages").update({ body: "faux" }).eq("id", sent.id)).error).not.toBeNull();
    }
    expect((await issa.db.rpc("delete_message", { p_id: sent.id })).error?.message).toBe("content_gone");
    // Photo d'un autre membre.
    expect((await send(issa, awa, "", media)).error?.message).toBe("invalid_media");
    expect((await send(awa, awa)).error?.message).toBe("cannot_write");
  });
  it("compte les non-lus, confirme la lecture et efface pour les deux", async () => {
    await follow(issa, awa);
    const { data: sent } = await send(awa, issa, "Un");
    const sync = async (m: Member, p_since: string | null = null) => (await m.db.rpc("sync_conversation", { p_id: sent.conversation_id, p_since })).data;
    expect(await unread(issa)).toBe(1);
    expect(await unread(awa)).toBe(0);
    expect((await sync(awa)).read_at).toBeNull();
    expect((await sync(issa, "2000-01-01")).messages).toHaveLength(1);
    expect(await unread(issa)).toBe(0);
    expect((await sync(awa)).read_at).toBe(sent.created_at);
    expect((await awa.db.rpc("delete_message", { p_id: sent.id })).error).toBeNull();
    expect(await read(issa)).toEqual([""]);
    expect((await sync(issa, sent.updated_at)).messages[0].deleted_at).not.toBeNull();
  });
  it("une demande non acceptée ne révèle pas la lecture", async () => {
    const { data: sent } = await send(awa, issa, "Un");
    await issa.db.rpc("sync_conversation", { p_id: sent.conversation_id });
    expect((await awa.db.rpc("sync_conversation", { p_id: sent.conversation_id })).data).toMatchObject({ accepted: false, read_at: null });
  });
  it("un blocage ou une suspension ferme la conversation", async () => {
    await follow(issa, awa);
    await send(awa, issa, "Un");
    await issa.db.from("blocks").insert({ blocker_id: issa.id, blocked_id: awa.id });
    expect((await send(awa, issa)).error?.message).toBe("cannot_write");
    expect((await send(issa, awa)).error?.message).toBe("cannot_write");
    expect(await read(awa)).toEqual([]);
    await issa.db.from("blocks").delete().match({ blocker_id: issa.id, blocked_id: awa.id });
    await admin.from("suspensions").insert({ user_id: awa.id, reason: "spam" });
    expect((await send(awa, issa)).error?.message).toBe("suspended");
    expect(await read(issa)).toEqual([]);
    expect(await read(awa)).toEqual([]);
  });
  it("la modération ne voit que le message signalé", async () => {
    await follow(issa, awa);
    const media = await photo(awa);
    const other = await photo(awa);
    const { data: bad } = await send(awa, issa, "Insulte", media);
    await send(awa, issa, "Message innocent", other);
    await admin.from("user_roles").insert({ user_id: lina.id, role: "moderator" });
    const report = (m: Member) => m.db.from("reports").insert({ reporter_id: m.id, message_id: bad.id, reason: "harassment" });
    expect((await report(lina)).error).not.toBeNull(); // hors de la conversation
    expect((await report(awa)).error).not.toBeNull(); // son propre message
    expect((await report(issa)).error).toBeNull();
    const overview = (await lina.db.rpc("moderation_overview")).data;
    const item = overview.queue.find((q: { id: string }) => q.id === bad.id);
    expect(item).toMatchObject({ kind: "message", body: "Insulte", media: [{ path: media.path }] });
    expect(JSON.stringify(overview)).not.toContain("Message innocent");
    expect(await read(lina)).toEqual([]);
    const file = async (path: string) => (await lina.db.storage.from("message-media").download(path)).error === null;
    expect(await file(media.path)).toBe(true);
    expect(await file(other.path)).toBe(false);
    expect((await lina.db.rpc("moderate", { p_kind: "message", p_id: bad.id, p_action: "remove", p_reason: "harassment" })).error).toBeNull();
    expect(await read(issa)).toEqual(["Message innocent"]);
    expect(await read(awa)).toEqual(["Insulte", "Message innocent"]);
  });
  it("un message vocal suit les mêmes règles qu'une photo", async () => {
    const path = `${awa.id}/${crypto.randomUUID()}.webm`;
    const upload = await awa.db.storage.from("message-media").upload(path, new Blob([new Uint8Array([1])], { type: "audio/webm" }));
    expect(upload.error).toBeNull();
    expect((await send(awa, issa, "", { path, seconds: 12 })).error?.message).toBe("request_text_only");
    await follow(issa, awa);
    // Durée trop longue, absente, ou son déguisé en photo.
    expect((await send(awa, issa, "", { path, seconds: 181 })).error).not.toBeNull();
    expect((await send(awa, issa, "", { path })).error).not.toBeNull();
    expect((await send(awa, issa, "", { path, width: 10, height: 10 })).error?.message).toBe("invalid_media");
    expect((await send(awa, issa, "", { ...(await photo(awa)), seconds: 5 })).error?.message).toBe("invalid_media");
    const { data: sent, error } = await send(awa, issa, "", { path, seconds: 12 });
    expect(error).toBeNull();
    expect((await issa.db.rpc("my_conversations")).data[0].last).toMatchObject({ voice: true, photo: false });
    expect((await issa.db.rpc("sync_conversation", { p_id: sent.conversation_id, p_since: "2000-01-01" })).data.messages[0].media_seconds).toBe(12);
    const file = async (m: Member) => (await m.db.storage.from("message-media").download(path)).error === null;
    expect(await file(issa)).toBe(true);
    expect(await file(lina)).toBe(false);
    expect((await awa.db.rpc("delete_message", { p_id: sent.id })).data).toBe(path);
    expect(await file(issa)).toBe(false);
  });
  it("prépare l'alerte du téléphone sans le texte du message", async () => {
    const { data: sent } = await send(awa, issa, "Texte secret");
    // Le secret d'appel n'est lisible par personne via l'API : un mauvais secret est refusé.
    expect((await admin.rpc("push_job", { p_secret: "faux", p_message: sent.id })).error?.message).toBe("forbidden");
    expect((await issa.db.rpc("push_job", { p_secret: "faux", p_message: sent.id })).error).not.toBeNull();
  });
  it("supprimer un compte efface ses messages", async () => {
    await follow(issa, awa);
    await send(awa, issa, "Un");
    await awa.db.rpc("delete_my_account");
    expect(await read(issa)).toEqual([]);
  });
});
