import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, createMember, createPost, visitor, type Member } from "../helpers";

let chef: Member, awa: Member, issa: Member, lea: Member;
beforeAll(async () => {
  [chef, awa, issa, lea] = (await Promise.all(["chef", "awa", "issa", "lea"].map((n) => createMember(n)))) as [Member, Member, Member, Member];
  await admin.from("user_roles").insert({ user_id: chef.id, role: "admin" });
});

const newPage = (m: Member, name: string, extra = {}) => m.db.from("pages").insert({ owner_id: m.id, name, category: "shop", ...extra }).select("id").single();
const page = async (m: Member, name: string) => (await newPage(m, name)).data!.id as string;
const publish = (m: Member, p_page: string, p_body: string, extra = {}) => m.db.rpc("create_post", { p_body, p_visibility: "public", p_page, ...extra });
const follow = (m: Member, page_id: string, user = m) => m.db.from("page_followers").insert({ page_id, user_id: user.id });
const sees = async (m: Member, table: string, id: string) => (await m.db.from(table).select("id").eq("id", id)).data?.length === 1;
const feed = async (m: Member) => ((await m.db.rpc("feed", { p_mode: "following", p_limit: 30 })).data as { id: string }[]).map((p) => p.id);
const count = async (table: string, id: string, column: string) => ((await admin.from(table).select(column).eq("id", id).single()).data as unknown as Record<string, number>)[column];

describe("pages", () => {
  it("chacun ne crée, ne change et ne supprime que ses pages", async () => {
    const id = await page(awa, "Tissus Awa");
    expect(await sees(issa, "pages", id)).toBe(true);
    expect((await visitor().from("pages").select("id")).error).not.toBeNull();
    expect((await issa.db.from("pages").insert({ owner_id: awa.id, name: "Volée", category: "shop" })).error?.code).toBe("42501");
    expect((await issa.db.from("pages").update({ name: "Volée" }).eq("id", id).select("id")).data).toEqual([]);
    expect((await issa.db.from("pages").delete().eq("id", id).select("id")).data).toEqual([]);
    for (const change of [{ owner_id: issa.id }, { followers_count: 9 }, { removed_at: null }]) expect((await awa.db.from("pages").update(change).eq("id", id)).error?.code).toBe("42501");
    expect((await awa.db.from("pages").update({ bio: "Bobo-Dioulasso" }).eq("id", id)).error).toBeNull();
    expect((await awa.db.from("pages").update({ avatar_path: `${issa.id}/${randomUUID()}.webp` }).eq("id", id)).error?.message).toBe("invalid_media");
  });
  it("refuse une fausse page de l'équipe et une sixième page", async () => {
    expect((await newPage(lea, "Support VÉLORA")).error?.message).toBe("name_reserved");
    expect((await newPage(chef, "VELORA Officiel")).error).toBeNull();
    for (let i = 0; i < 5; i++) expect((await newPage(lea, `Page ${i}`)).error).toBeNull();
    expect((await newPage(lea, "De trop")).error?.message).toBe("too_many_pages");
  });
  it("se cherche par son nom, sans accent", async () => {
    const id = await page(awa, "Épicerie du Faso");
    const { data } = await issa.db.rpc("search_pages", { p_query: "epicerie" });
    expect((data as { id: string }[]).map((p) => p.id)).toContain(id);
    expect((await issa.db.rpc("search_pages", { p_query: "%" })).data).toEqual([]);
  });
});

describe("publier au nom d'une page", () => {
  it("seul le propriétaire publie ; le profil et la page comptent séparément", async () => {
    const id = await page(awa, "Atelier");
    const before = await count("profiles", awa.id, "posts_count");
    expect((await publish(issa, id, "intrus")).error?.message).toBe("page_gone");
    const post = (await publish(awa, id, "Nouveau pagne", { p_visibility: "private" })).data as string;
    expect((await issa.db.from("posts").select("visibility,page_id,author_id").eq("id", post).single()).data).toEqual({ visibility: "public", page_id: id, author_id: awa.id });
    expect(await count("pages", id, "posts_count")).toBe(1);
    expect(await count("profiles", awa.id, "posts_count")).toBe(before);
    expect((await awa.db.from("posts").update({ visibility: "private" }).eq("id", post)).error).not.toBeNull();
    expect((await awa.db.rpc("edit_post", { p_id: post, p_body: "Corrigé", p_visibility: "private", p_comments: "everyone" })).error).toBeNull();
    expect(await sees(issa, "posts", post)).toBe(true);
    expect((await awa.db.from("posts").update({ page_id: null }).eq("id", post)).error?.code).toBe("42501");
  });
  it("un compte privé garde ses publications, sa page reste publique", async () => {
    const [moussa, id] = await createMember("moussa").then(async (m) => [m, await page(m, "Maquis Moussa")] as const);
    await moussa.db.from("profiles").update({ is_private: true }).eq("id", moussa.id);
    const perso = await createPost(moussa, "en famille");
    const post = (await publish(moussa, id, "Menu du jour")).data as string;
    expect([await sees(issa, "posts", perso), await sees(issa, "posts", post)]).toEqual([false, true]);
    // Partage, réaction, vue et suppression vers la corbeille suivent la même règle.
    expect((await issa.db.rpc("create_post", { p_body: "", p_visibility: "public", p_shared: post })).error).toBeNull();
    expect((await issa.db.from("reactions").insert({ user_id: issa.id, post_id: post, type: "like" })).error).toBeNull();
    await issa.db.rpc("record_post_views", { p_ids: [perso, post] });
    expect((await moussa.db.rpc("post_stats", { p_id: post })).data).toMatchObject({ views: 1, reactions: 1, shares: 1 });
    await moussa.db.rpc("trash_post", { p_id: post, p_trashed: true });
    expect(await sees(issa, "posts", post)).toBe(false);
  });
  it("un épinglage par page, un pour le profil", async () => {
    const id = await page(chef, "Épingles");
    const mine = await createPost(chef, "profil");
    const [a, b] = [(await publish(chef, id, "a")).data as string, (await publish(chef, id, "b")).data as string];
    for (const p_id of [mine, a, b]) expect((await chef.db.rpc("pin_post", { p_id, p_pinned: true })).error).toBeNull();
    const pinned = (await admin.from("posts").select("id").eq("author_id", chef.id).not("pinned_at", "is", null)).data!.map((p) => p.id as string);
    expect(pinned.sort()).toEqual([mine, b].sort());
  });
});

describe("suivre une page", () => {
  it("remplit le fil, sans mélanger la page et le profil de son propriétaire", async () => {
    const [nina, omar] = await Promise.all([createMember("nina"), createMember("omar")]);
    const id = await page(nina, "Chez Nina");
    const [perso, post] = [await createPost(nina, "perso"), (await publish(nina, id, "de la page")).data as string];
    expect((await follow(omar, id)).error).toBeNull();
    expect((await follow(omar, id, issa)).error?.code).toBe("42501");
    expect((await follow(nina, id)).error?.code).toBe("42501");
    expect(await feed(omar)).toEqual([post]);
    expect(await count("pages", id, "followers_count")).toBe(1);
    // La propriétaire voit un nombre, pas les noms.
    expect((await nina.db.from("page_followers").select("user_id").eq("page_id", id)).data).toEqual([]);
    await omar.db.from("page_followers").delete().eq("page_id", id);
    await omar.db.from("follows").insert({ follower_id: omar.id, following_id: nina.id });
    expect(await feed(omar)).toEqual([perso]);
    expect(await count("pages", id, "followers_count")).toBe(0);
  });
  it("« abonnés » pour commenter veut dire abonnés de la page", async () => {
    const id = await page(awa, "Débats");
    const post = (await publish(awa, id, "Votre avis ?", { p_comments: "followers" })).data as string;
    const comment = (m: Member) => m.db.from("comments").insert({ post_id: post, author_id: m.id, body: "oui" });
    await lea.db.from("follows").insert({ follower_id: lea.id, following_id: awa.id });
    expect((await comment(lea)).error).not.toBeNull();
    await follow(issa, id);
    expect((await comment(issa)).error).toBeNull();
  });
  it("bloquer le propriétaire cache la page et arrête l'abonnement", async () => {
    const [nina, omar] = await Promise.all([createMember("nina"), createMember("omar")]);
    const id = await page(nina, "Bloquée");
    const post = (await publish(nina, id, "x")).data as string;
    await follow(omar, id);
    await omar.db.from("blocks").insert({ blocker_id: omar.id, blocked_id: nina.id });
    expect([await sees(omar, "pages", id), await sees(omar, "posts", post)]).toEqual([false, false]);
    expect((await publish(omar, id, "x")).error).not.toBeNull();
    expect(await count("pages", id, "followers_count")).toBe(0);
  });
});

describe("modération d'une page", () => {
  const moderate = (p_kind: string, p_id: string, p_action: string, extra = {}) => chef.db.rpc("moderate", { p_kind, p_id, p_action, p_reason: "scam", ...extra });
  type Item = { id: string; kind: string; body: string; author: { id: string }; removed: boolean };
  const overview = async () => (await chef.db.rpc("moderation_overview")).data as { queue: Item[]; history: { target_id: string; can_restore: boolean }[] };

  it("retire la page avec ses publications, et ne rétablit que celles-là", async () => {
    const id = await page(issa, "Faux billets");
    const [bad, good] = [(await publish(issa, id, "déjà retirée")).data as string, (await publish(issa, id, "normale")).data as string];
    await moderate("post", bad, "remove");
    expect((await issa.db.from("reports").insert({ reporter_id: issa.id, page_id: id, reason: "scam" })).error).not.toBeNull();
    expect((await awa.db.from("reports").insert({ reporter_id: awa.id, page_id: id, reason: "scam" })).error).toBeNull();
    expect((await overview()).queue.find((i) => i.id === id)).toMatchObject({ kind: "page", author: { id: issa.id }, removed: false });
    expect((await awa.db.rpc("moderate", { p_kind: "page", p_id: id, p_action: "remove", p_reason: "scam" })).error?.message).toBe("not_moderator");

    expect((await moderate("page", id, "remove")).error).toBeNull();
    expect([await sees(awa, "pages", id), await sees(awa, "posts", good), await sees(issa, "pages", id)]).toEqual([false, false, true]);
    expect((await publish(issa, id, "encore")).error?.message).toBe("page_gone");
    expect((await issa.db.from("pages").update({ name: "Autre nom" }).eq("id", id).select("id")).data).toEqual([]);
    const after = await overview();
    expect(after.queue.some((i) => i.id === id)).toBe(false);
    expect(after.history.find((h) => h.target_id === id)?.can_restore).toBe(true);

    expect((await moderate("page", id, "restore")).error).toBeNull();
    expect([await sees(awa, "pages", id), await sees(awa, "posts", good), await sees(awa, "posts", bad)]).toEqual([true, true, false]);
  });
  it("une suspension cache la page ; la suppression efface ses publications", async () => {
    const nina = await createMember("nina");
    const id = await page(nina, "Temporaire");
    const post = (await publish(nina, id, "x")).data as string;
    await moderate("profile", nina.id, "suspend", { p_days: 1 });
    expect([await sees(awa, "pages", id), await sees(awa, "posts", post)]).toEqual([false, false]);
    expect((await newPage(nina, "Autre")).error?.message).toBe("suspended");
    await moderate("profile", nina.id, "unsuspend");
    expect((await nina.db.from("pages").delete().eq("id", id)).error).toBeNull();
    expect((await admin.from("posts").select("id").eq("id", post)).data).toEqual([]);
  });
});

describe("compétences, services et liens", () => {
  const good = { skills: ["couture"], services: [{ label: "Retouches", url: "" }], links: [{ label: "Boutique", url: "https://awa.example/" }] };
  it("chacun modifie les siens ; les autres membres les lisent", async () => {
    const id = await page(awa, "Vitrine");
    for (const [table, target] of [["pages", id], ["profiles", awa.id]] as const) {
      expect((await awa.db.from(table).update(good).eq("id", target)).error).toBeNull();
      expect((await issa.db.from(table).update({ links: [] }).eq("id", target).select("id")).data).toEqual([]);
      expect((await issa.db.from(table).select("skills,services,links").eq("id", target).single()).data).toEqual(good);
      expect((await visitor().from(table).select("links")).error).not.toBeNull();
    }
    expect((await awa.db.from("pages").update({ country: "BF", language: "fr" }).eq("id", id)).error).toBeNull();
  });
  it("la base refuse un lien dangereux ou une liste mal formée", async () => {
    const link = (url: unknown, extra = {}) => ({ links: [{ label: "x", url, ...extra }] });
    const eleven = Array.from({ length: 11 }, (_, i) => `c${i}`);
    for (const bad of [link("javascript:alert(1)"), link(""), link(null), link("https://a.b", { x: 1 }), { links: {} }, { links: ["a"] }, { services: [{ label: "", url: "" }] }, { services: [{ label: "x", url: "data:x" }] }, { skills: eleven }, { skills: [" a"] }])
      expect((await awa.db.from("profiles").update(bad).eq("id", awa.id)).error?.code, JSON.stringify(bad)).toBe("23514");
  });
  it("un service interdit est signalé et lisible par la modération ; un membre suspendu ne modifie rien", async () => {
    const m = await createMember("douteux");
    const id = await page(m, "Divers");
    const bad = { services: [{ label: "Vends cannabis, livraison", url: "" }] };
    expect((await m.db.from("pages").update(bad).eq("id", id)).error).toBeNull();
    expect((await m.db.from("profiles").update(bad).eq("id", m.id)).error).toBeNull();
    for (const [column, target] of [["page_id", id], ["profile_id", m.id]] as const) expect((await admin.from("reports").select("id").eq(column, target)).data).toHaveLength(1);
    expect(JSON.stringify((await chef.db.rpc("moderation_overview")).data)).toContain("Vends cannabis, livraison");
    await admin.from("suspensions").insert({ user_id: m.id, reason: "illegal" });
    expect((await m.db.from("profiles").update({ skills: ["x"] }).eq("id", m.id)).error?.message).toBe("suspended");
    expect((await m.db.from("pages").update({ skills: ["x"] }).eq("id", id)).error?.message).toBe("suspended");
  });
});
