import { beforeEach, describe, expect, it } from "vitest";
import { admin, createMember, visitor, type Member } from "../helpers";

let awa: Member, issa: Member, lina: Member;
beforeEach(async () => {
  [awa, issa, lina] = await Promise.all([createMember("awa"), createMember("issa"), createMember("lina")]);
});

const photo = async (m: Member) => {
  const path = `${m.id}/${crypto.randomUUID()}.webp`;
  expect((await m.db.storage.from("post-media").upload(path, new Blob([new Uint8Array([1])], { type: "image/webp" }))).error).toBeNull();
  return { path, width: 10, height: 10 };
};
const BASE = { title: "Téléphone Samsung", description: "Très bon état", price: 45000, currency: "XOF", category: "electronics", condition: "used", country: "BF", city: "Bobo-Dioulasso" };
const save = async (m: Member, changes = {}, media?: unknown) =>
  m.db.rpc("save_listing", { p_id: null, p_listing: { ...BASE, ...changes }, p_media: media ?? [await photo(m)] });
const sell = async (m: Member = awa, changes = {}) => {
  const { data, error } = await save(m, changes);
  expect(error).toBeNull();
  return data as string;
};
const market = async (m: Member, filter = {}) => (((await m.db.rpc("market_listings", filter).select("id")).data ?? []) as { id: string }[]).map((l) => l.id);
const sees = async (m: Member, id: string) => (await m.db.from("listings").select("id").eq("id", id)).data?.length === 1;
const contact = (m: Member, p_listing: string, p_body = "Disponible ?") => m.db.rpc("contact_seller", { p_listing, p_body });
const answer = (from: Member, to: Member) => from.db.rpc("send_message", { p_to: to.id, p_body: "Oui" });
const review = (m: Member, seller: Member, p_rating = 5, p_received = true, p_body = "Sérieux") =>
  m.db.rpc("save_review", { p_seller: seller.id, p_rating, p_received, p_body });
const summary = async (m: Member, seller: Member) => (await m.db.rpc("seller_summary", { p_seller: seller.id })).data;
const reviews = async (m: Member, seller: Member) => (await m.db.from("reviews").select("id,rating,received,body,reply,title").eq("seller_id", seller.id)).data ?? [];
const block = (m: Member, other: Member) => m.db.from("blocks").insert({ blocker_id: m.id, blocked_id: other.id });
const makeMinor = (m: Member) =>
  admin.from("profile_private").update({ birth_date: new Date(Date.now() - 15 * 366 * 864e5).toISOString().slice(0, 10) }).eq("user_id", m.id);
const message = (r: { error: { message: string } | null }) => r.error?.message;
/** Issa achète à Awa, qui répond. */
const deal = async () => {
  const id = await sell();
  expect((await contact(issa, id)).error).toBeNull();
  expect((await answer(awa, issa)).error).toBeNull();
  return id;
};

describe("annonces", () => {
  it("une annonce se publie, se cherche sans accent ni ordre, et se voit avec ses photos", async () => {
    const media = [await photo(awa), await photo(awa)];
    const { data: id } = await save(awa, {}, media);
    expect(await market(issa, { p_query: "bobo telephone" })).toContain(id);
    expect(await market(issa, { p_query: "telephone %" })).not.toContain(id);
    expect(await market(issa, { p_category: "food", p_seller: awa.id })).toEqual([]);
    expect(await market(issa, { p_country: "ML", p_seller: awa.id })).toEqual([]);
    expect(await market(issa, { p_country: "BF", p_category: "electronics", p_seller: awa.id })).toEqual([id]);
    expect((await issa.db.from("listing_media").select("path").eq("listing_id", id).order("position")).data).toEqual(media.map(({ path }) => ({ path })));
    expect((await issa.db.storage.from("post-media").download(media[0]!.path)).error).toBeNull();
    expect((await visitor().from("listings").select("id")).error).not.toBeNull();
    expect((await visitor().rpc("market_listings")).error).not.toBeNull();
  });
  it("la liste se poursuit page par page, sans doublon", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.unshift(await sell(awa, { title: `Lot ${i}` }));
    const { data } = await issa.db.from("listings").select("created_at").eq("id", ids[0]!).single();
    expect(await market(issa, { p_seller: awa.id })).toEqual(ids);
    expect(await market(issa, { p_seller: awa.id, p_before: data!.created_at, p_before_id: ids[0] })).toEqual(ids.slice(1));
  });
  it("il faut une vraie photo à soi, 18 ans, et accepter les messages", async () => {
    const stolen = await photo(issa);
    for (const media of [[], [stolen], [{ path: `${awa.id}/absent.webp`, width: 1, height: 1 }], null]) expect(message(await awa.db.rpc("save_listing", { p_id: null, p_listing: BASE, p_media: media }))).toBe("invalid_media");
    for (const wrong of [{ price: -1 }, { title: " a " }, { currency: "ZZZ" }, { category: "armes" }, { city: "" }]) expect((await save(awa, wrong)).error).not.toBeNull();
    await awa.db.from("profile_private").update({ message_requests: false }).eq("user_id", awa.id);
    expect(message(await save(awa))).toBe("requests_off");
    await makeMinor(lina);
    expect(message(await save(lina))).toBe("adults_only");
    expect(message(await contact(lina, await sell(issa)))).toBe("adults_only");
  });
  it("seul le vendeur modifie, vend ou supprime", async () => {
    const id = await sell();
    const edit = (m: Member) => m.db.rpc("save_listing", { p_id: id, p_listing: { ...BASE, price: 1, seller_id: issa.id, removed_at: null } });
    expect(message(await edit(issa))).toBe("content_gone");
    expect(message(await issa.db.rpc("set_listing_sold", { p_id: id, p_sold: true }))).toBe("content_gone");
    expect((await issa.db.from("listings").delete().eq("id", id).select()).data).toEqual([]);
    for (const m of [awa, issa]) {
      expect((await m.db.from("listings").update({ price: 2 }).eq("id", id)).error).not.toBeNull();
      expect((await m.db.from("listings").insert({ ...BASE, seller_id: m.id })).error).not.toBeNull();
    }
    expect((await edit(awa)).error).toBeNull();
    expect((await issa.db.from("listings").select("price,seller_id").eq("id", id).single()).data).toEqual({ price: 1, seller_id: awa.id });
    await awa.db.rpc("set_listing_sold", { p_id: id, p_sold: true });
    expect(await market(issa, { p_seller: awa.id })).toEqual([]);
    expect(await market(awa, { p_seller: awa.id })).toEqual([id]);
    expect(message(await contact(issa, id))).toBe("content_gone");
    expect((await awa.db.from("listings").delete().eq("id", id).select("id")).data).toHaveLength(1);
  });
  it("un vendeur bloqué ou suspendu disparaît du Marché", async () => {
    const id = await sell();
    await block(awa, issa);
    expect(await sees(issa, id)).toBe(false);
    expect(await summary(issa, awa)).toBeNull();
    expect(message(await contact(issa, id))).toBe("content_gone");
    expect(await sees(lina, id)).toBe(true);
    const media = [await photo(awa)];
    await admin.from("suspensions").insert({ user_id: awa.id, reason: "scam" });
    expect(await sees(lina, id)).toBe(false);
    expect(await market(lina, { p_seller: awa.id })).toEqual([]);
    expect(message(await save(awa, {}, media))).toBe("suspended");
  });
});

describe("avis", () => {
  it("il faut avoir contacté le vendeur, et qu'il ait répondu", async () => {
    expect(message(await review(issa, awa))).toBe("cannot_review");
    const id = await sell();
    expect(message(await contact(awa, id))).toBe("content_gone");
    await contact(issa, id);
    expect((await awa.db.from("messages").select("body")).data).toEqual([{ body: "À propos de votre annonce « Téléphone Samsung » : Disponible ?" }]);
    expect(message(await review(issa, awa))).toBe("cannot_review");
    expect((await issa.db.rpc("my_market_contacts")).data).toMatchObject([{ answered: false, review: null, seller: { id: awa.id } }]);
    await answer(awa, issa);
    // Une discussion privée ne suffit pas : elle doit partir d'une annonce.
    await answer(lina, awa);
    await answer(awa, lina);
    expect(message(await review(lina, awa))).toBe("cannot_review");
    expect((await review(issa, awa, 4)).error).toBeNull();
    expect(await summary(lina, awa)).toMatchObject({ listings: 1, reviews: 1, average: 4, not_received: 0 });
    expect((await awa.db.from("notifications").select("type").eq("type", "review")).data).toHaveLength(1);
    // Un seul avis par vendeur : le second remplace le premier.
    expect((await review(issa, awa, 2)).error).toBeNull();
    expect(await summary(lina, awa)).toMatchObject({ reviews: 1, average: 2 });
    expect((await review(issa, awa, 6)).error).not.toBeNull();
    for (const m of [awa, issa, lina]) {
      expect((await m.db.from("reviews").insert({ seller_id: awa.id, author_id: m.id, title: "x", rating: 5, received: true })).error).not.toBeNull();
      expect((await m.db.from("reviews").update({ rating: 5 }).eq("seller_id", awa.id)).error).not.toBeNull();
      expect((await m.db.from("reviews").delete().eq("seller_id", awa.id)).error).not.toBeNull();
      expect((await m.db.from("market_contacts").insert({ buyer_id: m.id, seller_id: awa.id, title: "x" })).error).not.toBeNull();
    }
    expect((await awa.db.from("market_contacts").select("*")).data).toEqual([]);
  });
  it("un vendeur malhonnête ne peut ni empêcher ni effacer l'avis", async () => {
    const id = await deal();
    await awa.db.from("listings").delete().eq("id", id);
    await block(awa, issa);
    expect((await issa.db.rpc("my_market_contacts")).data).toMatchObject([{ answered: true, title: "Téléphone Samsung" }]);
    // « Jamais reçu » compte 1 sur 5 et prévient la modération.
    expect((await review(issa, awa, 5, false, "Il a disparu")).error).toBeNull();
    expect(await reviews(lina, awa)).toMatchObject([{ rating: 1, received: false, body: "Il a disparu" }]);
    expect(await summary(lina, awa)).toMatchObject({ average: 1, not_received: 1 });
    expect((await admin.from("reports").select("reason,reporter_id").eq("profile_id", awa.id)).data).toEqual([{ reason: "scam", reporter_id: issa.id }]);
    const [mine] = await reviews(awa, awa);
    expect(message(await awa.db.rpc("delete_review", { p_id: mine!.id }))).toBe("content_gone");
    expect((await issa.db.rpc("delete_review", { p_id: mine!.id })).error).toBeNull();
    expect(await summary(lina, awa)).toMatchObject({ reviews: 0, average: null });
  });
  it("le vendeur répond une seule fois, et changer l'avis efface la réponse", async () => {
    await deal();
    await review(issa, awa, 3);
    const id = (await reviews(awa, awa))[0]!.id as string;
    const reply = (m: Member, p_reply = "Merci") => m.db.rpc("reply_review", { p_id: id, p_reply });
    expect(message(await reply(lina))).toBe("content_gone");
    expect((await reply(awa, "  ")).error).not.toBeNull();
    expect((await reply(awa)).error).toBeNull();
    expect(message(await reply(awa, "Encore"))).toBe("content_gone");
    expect(await reviews(lina, awa)).toMatchObject([{ reply: "Merci" }]);
    expect((await issa.db.from("notifications").select("type").eq("type", "review_reply")).data).toHaveLength(1);
    await review(issa, awa, 1);
    expect(await reviews(lina, awa)).toMatchObject([{ rating: 1, reply: null }]);
  });
});

describe("modération du Marché", () => {
  it("une annonce ou un avis signalé se retire, et se rétablit", async () => {
    const omar = await createMember("omar");
    await admin.from("user_roles").insert({ user_id: omar.id, role: "moderator" });
    const id = await deal();
    await review(issa, awa, 1, true, "Insulte");
    const reviewId = (await reviews(awa, awa))[0]!.id as string;
    const report = (m: Member, target: object) => m.db.from("reports").insert({ reporter_id: m.id, reason: "scam", ...target });
    expect((await report(awa, { listing_id: id })).error).not.toBeNull();
    expect((await report(issa, { review_id: reviewId })).error).not.toBeNull();
    expect((await report(lina, { listing_id: id })).error).toBeNull();
    expect((await report(awa, { review_id: reviewId })).error).toBeNull();

    const overview = async () => (await omar.db.rpc("moderation_overview")).data;
    const queue = (await overview()).queue as { id: string; kind: string; body: string; media: { path: string }[]; author: { id: string } }[];
    const listing = queue.find((q) => q.id === id)!;
    expect(listing).toMatchObject({ kind: "listing", author: { id: awa.id }, media: [{ width: 10 }] });
    expect(listing.body).toContain("45000 XOF, Bobo-Dioulasso");
    expect(queue.find((q) => q.id === reviewId)).toMatchObject({ kind: "review", author: { id: issa.id }, body: "1/5 : Téléphone Samsung\nInsulte" });

    const moderate = (m: Member, p_kind: string, p_id: string, p_action: string) => m.db.rpc("moderate", { p_kind, p_id, p_action, p_reason: p_action === "remove" ? "scam" : null });
    expect((await moderate(lina, "listing", id, "remove")).error).not.toBeNull();
    expect((await moderate(omar, "listing", id, "remove")).error).toBeNull();
    expect((await moderate(omar, "review", reviewId, "remove")).error).toBeNull();
    expect(await sees(lina, id)).toBe(false);
    expect(await sees(awa, id)).toBe(true);
    expect((await omar.db.storage.from("post-media").download(listing.media[0]!.path)).error).toBeNull();
    expect((await lina.db.storage.from("post-media").download(listing.media[0]!.path)).error).not.toBeNull();
    expect(await reviews(awa, awa)).toEqual([]);
    expect(await summary(lina, awa)).toMatchObject({ reviews: 0, listings: 0 });
    // Ni supprimer ni réécrire ne contourne le retrait d'un avis.
    expect(message(await issa.db.rpc("delete_review", { p_id: reviewId }))).toBe("content_gone");
    await review(issa, awa, 1, true, "Encore");
    expect(await reviews(lina, awa)).toEqual([]);
    const history = (await overview()).history as { target_id: string; can_restore: boolean }[];
    expect(history.filter((h) => [id, reviewId].includes(h.target_id)).every((h) => h.can_restore)).toBe(true);
    await moderate(omar, "listing", id, "restore");
    await moderate(omar, "review", reviewId, "restore");
    expect(await sees(lina, id)).toBe(true);
    expect(await reviews(lina, awa)).toHaveLength(1);
  });
});
