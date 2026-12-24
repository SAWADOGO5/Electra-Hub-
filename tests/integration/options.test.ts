import { randomBytes, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, createMember, createPost, PASSWORD, visitor, type Member } from "../helpers";

let awa: Member, issa: Member, lea: Member;
beforeAll(async () => {
  [awa, issa, lea] = await Promise.all([createMember("awa"), createMember("issa"), createMember("lea")]);
});

const COLUMNS = "id,body,edited_at,pinned_at,trashed_at,shares_count,is_share,shared_post_id,link_title,can_comment,original(id,body)";
const read = async (m: Member, id: string) =>
  (await m.db.from("posts").select(COLUMNS).eq("id", id).maybeSingle()).data as unknown as Record<string, unknown> & { original: { id: string } | null };
const edit = (m: Member, id: string, body: string, more = {}) =>
  m.db.rpc("edit_post", { p_id: id, p_body: body, p_visibility: "public", p_comments: "everyone", ...more });
const share = (m: Member, id: string, body = "", visibility = "public") =>
  m.db.rpc("create_post", { p_body: body, p_visibility: visibility, p_shared: id });
const trash = (m: Member, id: string, on = true) => m.db.rpc("trash_post", { p_id: id, p_trashed: on });
const comment = (m: Member, id: string) => m.db.from("comments").insert({ post_id: id, author_id: m.id, body: "Bravo" });

describe("modifier une publication", () => {
  it("seul l'auteur modifie, et la modification est signalée", async () => {
    const id = await createPost(awa, "Premier texte");
    expect((await edit(issa, id, "Piraté")).error?.message).toBe("content_gone");
    // Changer seulement la visibilité n'affiche pas « modifiée ».
    expect((await edit(awa, id, "Premier texte", { p_visibility: "followers" })).error).toBeNull();
    expect((await read(awa, id)).edited_at).toBeNull();
    expect(await read(issa, id)).toBeNull();
    expect((await edit(awa, id, "  Second texte ")).error).toBeNull();
    const post = await read(issa, id);
    expect(post.body).toBe("Second texte");
    expect(post.edited_at).not.toBeNull();
    expect((await edit(awa, id, "  ")).error?.message).toBe("empty_post");
    // Jamais d'écriture directe : ni texte, ni date, ni compteur.
    for (const change of [{ body: "x" }, { trashed_at: null }, { shares_count: 9 }, { pinned_at: null }])
      expect((await awa.db.from("posts").update(change).eq("id", id)).error).not.toBeNull();
  });
  it("refuse après un retrait, ou quand une publicité est validée pour ce texte", async () => {
    const removed = await createPost(awa, "Retirée");
    await admin.from("posts").update({ removed_at: new Date().toISOString() }).eq("id", removed);
    expect((await edit(awa, removed, "Autre")).error?.message).toBe("post_removed");
    const ad = await createPost(awa, "Ma publicité");
    expect((await awa.db.rpc("request_sponsorship", { p_post: ad, p_country: null, p_days: 3 })).error).toBeNull();
    expect((await edit(awa, ad, "Autre chose")).error?.message).toBe("sponsored_locked");
    expect((await edit(awa, ad, "Ma publicité", { p_comments: "nobody" })).error).toBeNull();
  });
  it("photos : garder, ajouter, retirer, et rien d'autre que ses propres fichiers", async () => {
    const photo = async (m: Member) => {
      const path = `${m.id}/${randomUUID()}.webp`;
      expect((await m.db.storage.from("post-media").upload(path, new Blob([new Uint8Array([1])], { type: "image/webp" }))).error).toBeNull();
      return { path, width: 10, height: 10, alt: "" };
    };
    const [a, b, c, other, elsewhere] = await Promise.all([photo(awa), photo(awa), photo(awa), photo(issa), photo(awa)]);
    const id = await createPost(awa, "", "public", [a, b]);
    await createPost(awa, "Autre publication", "public", [elsewhere]);
    const paths = async () => (await issa.db.from("post_media").select("path,alt").eq("post_id", id).order("position")).data;
    const withMedia = (m: Member, p_media: unknown, body = "") => edit(m, id, body, { p_media });

    expect((await withMedia(issa, [])).error?.message).toBe("content_gone");
    for (const bad of [[a, other], [a, a], [a, elsewhere], [{ ...a, path: `${awa.id}/absente.webp` }], [{}], {}, [a, b, c, a, b]])
      expect((await withMedia(awa, bad)).error?.message).toBe("invalid_media");
    expect((await withMedia(awa, [])).error?.message).toBe("empty_post");
    // Décrire une photo n'est pas la changer.
    expect((await withMedia(awa, [{ ...a, alt: "Marché" }, b])).data).toEqual([]);
    expect((await read(awa, id)).edited_at).toBeNull();
    // Sans liste, les photos restent.
    expect((await edit(awa, id, "")).error).toBeNull();
    expect(await paths()).toEqual([{ path: a.path, alt: "Marché" }, { path: b.path, alt: "" }]);

    expect((await withMedia(awa, [b, c])).data).toEqual([a.path]);
    expect(await paths()).toEqual([{ path: b.path, alt: "" }, { path: c.path, alt: "" }]);
    expect((await read(awa, id)).edited_at).not.toBeNull();
    // La photo retirée n'est plus lisible par les autres.
    expect((await issa.db.storage.from("post-media").download(a.path)).error).not.toBeNull();

    expect((await awa.db.rpc("request_sponsorship", { p_post: id, p_country: null, p_days: 3 })).error).toBeNull();
    expect((await withMedia(awa, [b])).error?.message).toBe("sponsored_locked");
    expect((await withMedia(awa, [b, c])).error).toBeNull();
  });
  it("un texte modifié repasse par la détection automatique", async () => {
    const id = await createPost(awa, "Bonjour");
    await edit(awa, id, "Je vends de la cocaïne, contactez-moi sur WhatsApp");
    await edit(awa, id, "Je vends de la cocaïne pas chère, contactez-moi sur WhatsApp");
    expect((await admin.from("reports").select("reason").eq("post_id", id)).data).toEqual([{ reason: "illegal" }]);
  });
});

describe("partager", () => {
  it("montre l'original, compte le partage et prévient l'auteur", async () => {
    const id = await createPost(awa, "Original");
    const { data, error } = await share(issa, id, "À lire");
    expect(error).toBeNull();
    const post = await read(lea, data);
    expect(post).toMatchObject({ body: "À lire", is_share: true, original: { id, body: "Original" } });
    expect((await read(awa, id)).shares_count).toBe(1);
    expect((await awa.db.from("notifications").select("type,actor_id").eq("post_id", data)).data).toEqual([{ type: "share", actor_id: issa.id }]);
    // Partager le partage renvoie à l'original.
    const again = (await share(lea, data)).data;
    expect((await read(awa, again)).shared_post_id).toBe(id);
    // L'original disparaît : le partage reste, sans son contenu.
    await trash(awa, id);
    expect(await read(lea, data)).toMatchObject({ is_share: true, original: null });
    // Même l'auteur ne le revoit pas dans le partage tant qu'il est à la corbeille.
    expect((await read(awa, data)).original).toBeNull();
    expect((await share(lea, data)).error?.message).toBe("not_shareable");
    await awa.db.from("posts").delete().eq("id", id);
    expect(await read(lea, data)).toMatchObject({ is_share: true, shared_post_id: null, original: null });
  });
  it("refuse tout ce qui n'est pas public, et cache l'original à qui n'a plus le droit", async () => {
    const [followers, mine] = await Promise.all([createPost(awa, "Abonnés", "followers"), createPost(awa, "Moi", "private")]);
    for (const id of [followers, mine, randomUUID()]) {
      expect((await share(issa, id)).error?.message).toBe("not_shareable");
      expect((await share(awa, id)).error?.message).toBe("not_shareable");
    }
    const secret = await createMember("secret");
    const id = await createPost(secret, "Compte bientôt privé");
    const shared = (await share(issa, id)).data;
    await secret.db.from("profiles").update({ is_private: true }).eq("id", secret.id);
    expect((await read(lea, shared)).original).toBeNull();
    expect((await share(lea, id)).error?.message).toBe("not_shareable");
    const blocker = await createMember("bloqueur");
    const hidden = await createPost(blocker, "Pas pour Léa");
    const viaIssa = (await share(issa, hidden)).data;
    await blocker.db.from("blocks").insert({ blocker_id: blocker.id, blocked_id: lea.id });
    expect((await read(lea, viaIssa)).original).toBeNull();
    expect((await share(lea, hidden)).error?.message).toBe("not_shareable");
  });
  it("un partage réservé ne prévient pas, et ne se sponsorise pas", async () => {
    const id = await createPost(awa, "Original discret");
    const quiet = (await share(issa, id, "", "private")).data;
    expect((await admin.from("notifications").select("id").eq("post_id", quiet)).data).toEqual([]);
    const open = (await share(issa, id)).data;
    expect((await issa.db.rpc("request_sponsorship", { p_post: open, p_country: null, p_days: 3 })).error?.message).toBe("not_sponsorable");
  });
  it("une actualité partagée garde le vrai titre, jamais un lien inventé", async () => {
    const link = `https://www.footmercato.net/a-${randomUUID()}`;
    const title = `Un vrai titre de football ${randomUUID()}`;
    const at = new Date().toUTCString().slice(5, 25) + " +0000";
    await admin.rpc("news_import", { p_feed: `<item><title>${title}</title><link>${link}</link><pubDate>${at}</pubDate></item>` });
    const { data } = await awa.db.rpc("create_post", { p_body: "Mon avis", p_visibility: "public", p_link: link });
    expect((await read(issa, data)).link_title).toBe(title);
    expect((await awa.db.rpc("create_post", { p_body: "", p_visibility: "public", p_link: "https://evil.example/" })).error?.message).toBe("news_gone");
  });
});

describe("épingler et commentaires", () => {
  it("une seule publication épinglée, choisie par son auteur", async () => {
    const m = await createMember("pin");
    const [a, b] = [await createPost(m, "A"), await createPost(m, "B")];
    const pin = (who: Member, id: string, on = true) => who.db.rpc("pin_post", { p_id: id, p_pinned: on });
    expect((await pin(issa, a)).error?.message).toBe("content_gone");
    await pin(m, a);
    expect((await pin(m, b)).error).toBeNull();
    expect([(await read(m, a)).pinned_at, (await read(m, b)).pinned_at !== null]).toEqual([null, true]);
    await pin(m, a, false); // ne touche pas à l'autre
    expect((await read(m, b)).pinned_at).not.toBeNull();
    await pin(m, b, false);
    expect((await read(m, b)).pinned_at).toBeNull();
  });
  it("respecte qui peut commenter", async () => {
    const id = await createPost(awa, "Discutons");
    const allow = (value: string) => awa.db.from("posts").update({ comments_from: value }).eq("id", id);
    await allow("nobody");
    expect((await comment(issa, id)).error).not.toBeNull();
    expect((await read(issa, id)).can_comment).toBe(false);
    expect((await comment(awa, id)).error).toBeNull();
    await allow("followers");
    expect((await comment(issa, id)).error).not.toBeNull();
    await issa.db.from("follows").insert({ follower_id: issa.id, following_id: awa.id });
    expect((await comment(issa, id)).error).toBeNull();
    await allow("everyone");
    expect((await comment(lea, id)).error).toBeNull();
    expect((await allow("n'importe quoi")).error).not.toBeNull();
    await issa.db.from("posts").update({ comments_from: "nobody" }).eq("id", id);
    expect((await read(lea, id)).can_comment).toBe(true);
  });
});

describe("corbeille", () => {
  const count = async (m: Member) => (await m.db.from("profiles").select("posts_count").eq("id", m.id).single()).data!.posts_count;
  it("cache la publication, ses commentaires et ses photos, puis tout revient", async () => {
    const m = await createMember("tri");
    const id = await createPost(m, "À la corbeille");
    await comment(issa, id);
    await m.db.rpc("pin_post", { p_id: id, p_pinned: true });
    expect((await trash(issa, id)).error?.message).toBe("content_gone");
    expect((await trash(m, id)).error).toBeNull();
    expect(await count(m)).toBe(0);
    expect(await read(issa, id)).toBeNull();
    expect((await lea.db.from("comments").select("id").eq("post_id", id)).data).toEqual([]);
    expect((await m.db.rpc("feed", { p_mode: "following" }).select("id")).data).toEqual([]);
    expect(await read(m, id)).toMatchObject({ pinned_at: null, body: "À la corbeille" });
    expect((await edit(m, id, "Non")).error?.message).toBe("content_gone");
    expect((await comment(m, id)).error).not.toBeNull();
    await trash(m, id, false);
    expect((await read(issa, id)).body).toBe("À la corbeille");
    expect(await count(m)).toBe(1);
  });
  it("arrête une publicité en cours", async () => {
    const m = await createMember("pub");
    const id = await createPost(m, "Publicité");
    await admin.from("sponsorships").insert({ post_id: id, user_id: m.id, days: 3, status: "active", starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 86_400_000).toISOString() });
    await trash(m, id);
    const shown = async () => ((await lea.db.rpc("next_sponsored")).data as { post_id: string }[]).map((r) => r.post_id);
    for (let i = 0; i < 5; i++) expect(await shown()).not.toContain(id);
  });
  it("le nettoyage est réservé à VELORA", async () => {
    const args = { p_secret: "0".repeat(64) };
    for (const [name, more] of [["trash_due", {}], ["trash_purge", { p_ids: [] }]] as const) {
      expect((await awa.db.rpc(name, { ...args, ...more })).error?.code).toBe("42501");
      expect((await admin.rpc(name, { ...args, ...more })).error?.message).toBe("forbidden");
    }
  });
});

describe("réglages et appareils", () => {
  it("chacun modifie ses réglages, et eux seuls", async () => {
    const m = await createMember("choix");
    expect((await m.db.from("profile_private").update({ theme: "sombre", data_saver: true }).eq("user_id", m.id)).error).toBeNull();
    await issa.db.from("profile_private").update({ theme: "clair" }).eq("user_id", m.id);
    expect((await m.db.from("profile_private").select("theme,data_saver").single()).data).toEqual({ theme: "sombre", data_saver: true });
    expect((await m.db.from("profile_private").update({ text_size: "énorme" }).eq("user_id", m.id)).error).not.toBeNull();
    expect((await m.db.from("profile_private").update({ birth_date: "2000-01-01" }).eq("user_id", m.id)).error).not.toBeNull();
  });
  it("une catégorie coupée ne crée plus de notification", async () => {
    const m = await createMember("calme");
    const id = await createPost(m, "Chut");
    await m.db.from("profile_private").update({ notify_reactions: false, notify_shares: false }).eq("user_id", m.id);
    await issa.db.from("reactions").insert({ post_id: id, user_id: issa.id, type: "love" });
    await share(issa, id);
    await comment(issa, id);
    expect((await m.db.from("notifications").select("type")).data).toEqual([{ type: "comment" }]);
  });
  it("liste ses appareils et déconnecte les autres, avec leurs notifications", async () => {
    const phone = await createMember("tel");
    const other = visitor();
    await other.auth.signInWithPassword({ email: phone.email, password: PASSWORD });
    const push = { p_endpoint: `https://fcm.googleapis.com/fcm/send/${randomUUID()}`, p_p256dh: randomBytes(65).toString("base64url"), p_auth: randomBytes(16).toString("base64url") };
    expect((await other.rpc("save_push_subscription", push)).error).toBeNull();
    const devices = async () => (await phone.db.rpc("my_devices")).data as { id: string; is_current: boolean }[];
    const before = await devices();
    expect(before.map((d) => d.is_current)).toEqual([true, false]);
    // Ni celui d'un autre membre, ni le sien.
    expect((await issa.db.rpc("disconnect_device", { p_id: before[1]!.id })).data).toBe(0);
    expect((await phone.db.rpc("disconnect_device", { p_id: before[0]!.id })).data).toBe(0);
    expect((await phone.db.rpc("disconnect_device", { p_id: before[1]!.id })).data).toBe(1);
    expect(await devices()).toHaveLength(1);
    expect((await phone.db.from("push_subscriptions").select("endpoint")).data).toEqual([]);
    expect((await other.auth.refreshSession()).error).not.toBeNull();
    // Son jeton encore valable quelques minutes ne permet pas de se réinscrire aux notifications.
    await other.rpc("save_push_subscription", push);
    expect((await phone.db.from("push_subscriptions").select("endpoint")).data).toEqual([]);
    expect((await visitor().rpc("my_devices")).error).not.toBeNull();
  });
});
