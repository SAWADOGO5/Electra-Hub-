import { beforeEach, describe, expect, it } from "vitest";
import { admin, createMember, createPost, type Member } from "../helpers";

let awa: Member, issa: Member, chef: Member;
beforeEach(async () => {
  [awa, issa, chef] = await Promise.all([createMember("awa"), createMember("issa"), createMember("chef")]);
  await admin.from("user_roles").insert({ user_id: chef.id, role: "moderator" });
});

const BASE = { title: "Pagne", description: "", price: 5000, currency: "XOF", category: "fashion", condition: "new", country: "BF", city: "Ouagadougou" };
const save = async (changes: object, id: string | null = null) => {
  const path = `${awa.id}/${crypto.randomUUID()}.webp`;
  await awa.db.storage.from("post-media").upload(path, new Blob([new Uint8Array([1])], { type: "image/webp" }));
  return awa.db.rpc("save_listing", { p_id: id, p_listing: { ...BASE, ...changes }, p_media: id ? [] : [{ path, width: 1, height: 1 }] });
};
const sees = async (m: Member, id: string) => (await m.db.from("listings").select("id").eq("id", id)).data?.length === 1;
const state = async (id: string) => (await awa.db.from("listings").select("pending,removed_at").eq("id", id).single()).data!;
const reports = async (column: string, id: string) => (await admin.from("reports").select("reason,reporter_id,outcome").eq(column, id)).data;
const moderate = (p_id: string, p_action: string) => chef.db.rpc("moderate", { p_kind: "listing", p_id, p_action, p_reason: p_action === "dismiss" ? null : "illegal" });
const AUTO = { reason: "illegal", reporter_id: null, outcome: null };

describe("produits interdits", () => {
  it("une annonce clairement interdite est refusée, même déguisée ou à la modification", async () => {
    for (const title of ["Cocaïne pure", "c0caïne", "C.O.C.A.I.N.E", "Tramadol 225", "Fusil de chasse", "Faux-passeport", "Fake ID", "Ivoire d'éléphant", "Compte WhatsApp : vends mon rein"])
      expect((await save({ title })).error?.message, title).toBe("forbidden_item");
    expect((await save({ description: "Discret, je livre aussi du cannabis" })).error?.message).toBe("forbidden_item");
    const { data: id } = await save({});
    expect((await save({ title: "Kalachnikov" }, id)).error?.message).toBe("forbidden_item");
    expect((await awa.db.from("listings").select("title").eq("id", id).single()).data).toEqual({ title: "Pagne" });
  });
  it("une annonce ordinaire passe", async () => {
    for (const title of ["Robe ivoire", "Attiéké de Côte d'Ivoire", "iPhone 15 Pro 256 Go", "Jus de grenade", "Volet roulant", "Armoire 3 portes"]) {
      const { data: id, error } = await save({ title });
      expect(error, title).toBeNull();
      expect(await sees(issa, id), title).toBe(true);
    }
  });
  it("une annonce douteuse reste cachée jusqu'à l'accord de la modération", async () => {
    const { data: id } = await save({ title: "Pistolet à eau" });
    expect(await state(id)).toMatchObject({ pending: true });
    expect(await sees(issa, id)).toBe(false);
    expect((await issa.db.rpc("contact_seller", { p_listing: id, p_body: "Dispo ?" })).error?.message).toBe("content_gone");
    expect(await reports("listing_id", id)).toEqual([AUTO]);
    // Corriger le texte ne contourne pas la décision, et ne crée pas un deuxième signalement.
    await save({ title: "Jouet" }, id);
    await save({ title: "Pistolet jouet" }, id);
    expect(await sees(issa, id)).toBe(false);
    expect(await reports("listing_id", id)).toHaveLength(1);
    expect((await moderate(id, "dismiss")).error).toBeNull();
    expect(await state(id)).toEqual({ pending: false, removed_at: null });
    expect(await sees(issa, id)).toBe(true);
    // Le prix peut changer ; un nouveau texte douteux est relu.
    await save({ title: "Pistolet jouet", price: 1 }, id);
    expect(await sees(issa, id)).toBe(true);
    await save({ title: "Pistolet" }, id);
    expect(await sees(issa, id)).toBe(false);
  });
  it("une annonce refusée par la modération reste cachée", async () => {
    const { data: id } = await save({ title: "Médicaments en gros" });
    expect((await moderate(id, "remove")).error).toBeNull();
    expect((await state(id)).pending).toBe(false);
    await save({ title: "Pagne" }, id);
    expect(await sees(issa, id)).toBe(false);
  });
  it("le vendeur ne peut pas lever l'attente lui-même", async () => {
    const { data: id } = await save({ title: "Machette", pending: false, removed_at: null });
    expect((await awa.db.from("listings").update({ pending: false, removed_at: null }).eq("id", id)).error).not.toBeNull();
    expect((await state(id)).pending).toBe(true);
    expect((await awa.db.rpc("moderate", { p_kind: "listing", p_id: id, p_action: "dismiss" })).error).not.toBeNull();
    expect((await awa.db.from("reports").select("id").eq("listing_id", id)).data).toEqual([]);
  });
});

describe("publications, commentaires et présentations", () => {
  it("vendre un produit interdit est signalé, en parler reste libre", async () => {
    const sale = await createPost(awa, "Je vends du tramadol, livraison rapide");
    const talk = await createPost(awa, "La cocaïne détruit des familles. Protégeons nos enfants.");
    const normal = await createPost(awa, "Je vends des pagnes, WhatsApp 70 12 34 56");
    expect(await reports("post_id", sale)).toEqual([AUTO]);
    expect(await reports("post_id", talk)).toEqual([]);
    expect(await reports("post_id", normal)).toEqual([]);
    const comment = await issa.db.from("comments").insert({ post_id: talk, author_id: issa.id, body: "Cannabis dispo, appelez 70-12-34-56" }).select("id").single();
    expect(await reports("comment_id", comment.data!.id)).toEqual([AUTO]);
    expect((await issa.db.from("profiles").update({ bio: "Faux passeports à vendre" }).eq("id", issa.id)).error).toBeNull();
    expect(await reports("profile_id", issa.id)).toEqual([AUTO]);
    const { data } = await chef.db.rpc("moderation_overview");
    expect((data as { queue: { id: string; reasons: string[] }[] }).queue.find((q) => q.id === sale)?.reasons).toEqual(["illegal"]);
  });
  it("un membre ne peut pas signaler sans son nom", async () => {
    const post = await createPost(awa, "Bonjour");
    expect((await issa.db.from("reports").insert({ post_id: post, reason: "illegal" })).error).not.toBeNull();
    expect((await issa.db.from("reports").insert({ post_id: post, reason: "illegal", reporter_id: issa.id })).error).toBeNull();
  });
});
