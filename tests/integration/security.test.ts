import { beforeAll, describe, expect, it } from "vitest";
import { admin, createMember, createPost, visitor, type Member } from "../helpers";

let awa: Member, issa: Member, lina: Member;
const pixel = new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" });

beforeAll(async () => {
  [awa, issa, lina] = await Promise.all([createMember("awa"), createMember("issa"), createMember("lina")]);
});

const canSee = async (m: Member, post: string) =>
  ((await m.db.from("posts").select("id").eq("id", post)).data ?? []).length === 1;

describe("visiteur non connecté", () => {
  it.each(["profiles", "posts", "comments", "reactions", "follows", "blocks", "reports", "profile_private", "user_roles", "post_media", "suspensions", "saves", "notifications", "verification_requests", "sponsorships", "ad_payments", "push_subscriptions", "referrals", "ad_day_entries", "conversations", "messages", "stories", "story_views"])(
    "ne peut pas lire %s",
    async (table) => {
      const { data, error } = await visitor().from(table).select("*").limit(1);
      expect(error).not.toBeNull();
      expect(data).toBeNull();
    },
  );
  it("ne peut appeler aucune fonction", async () => {
    expect((await visitor().rpc("feed")).error).not.toBeNull();
    expect((await visitor().rpc("create_post", { p_body: "x", p_visibility: "public" })).error).not.toBeNull();
    expect((await visitor().rpc("delete_my_account")).error).not.toBeNull();
    expect((await visitor().rpc("moderation_overview")).error).not.toBeNull();
    expect((await visitor().rpc("my_conversations")).error).not.toBeNull();
    expect((await visitor().rpc("free_ad_days")).error).not.toBeNull();
  });
});

describe("profils", () => {
  it("interdit de s'attribuer un badge, un type de compte ou des compteurs", async () => {
    for (const patch of [{ is_verified: true }, { account_type: "business" }, { followers_count: 1e6 }]) {
      expect((await awa.db.from("profiles").update(patch).eq("id", awa.id)).error).not.toBeNull();
    }
    expect((await awa.db.from("user_roles").insert({ user_id: awa.id, role: "admin" })).error).not.toBeNull();
  });
  it("interdit de modifier le profil d'autrui", async () => {
    await awa.db.from("profiles").update({ bio: "piraté" }).eq("id", issa.id);
    const { data } = await admin.from("profiles").select("bio").eq("id", issa.id).single();
    expect(data?.bio).toBe("");
  });
  it("cache la date de naissance aux autres", async () => {
    expect((await issa.db.from("profile_private").select("*").eq("user_id", awa.id)).data).toEqual([]);
    expect((await awa.db.from("profile_private").select("*")).data).toHaveLength(1);
  });
  it("impose un nom unique, valide, non réservé, et l'âge minimum", async () => {
    const nouveau = await createMember("nouveau", { complete: false });
    const args = { p_display_name: "N", p_birth_date: "1995-01-01", p_country: "BF", p_language: "fr" };
    expect((await nouveau.db.rpc("complete_profile", { ...args, p_username: awa.username })).error?.code).toBe("23505");
    expect((await nouveau.db.rpc("complete_profile", { ...args, p_username: "Non Valide" })).error?.code).toBe("23514");
    expect((await nouveau.db.rpc("complete_profile", { ...args, p_username: "admin" })).error?.message).toBe("username_reserved");
    // 17 ans et demi : refusé par la base elle-même.
    const young = new Date(Date.now() - 17.5 * 365.25 * 864e5).toISOString().slice(0, 10);
    expect((await nouveau.db.rpc("complete_profile", { ...args, p_username: "jeune_x", p_birth_date: young })).error?.message).toBe("too_young");
    // Contourner la vérification d'âge par une modification directe est refusé.
    expect((await nouveau.db.from("profiles").update({ username: "contourne_x" }).eq("id", nouveau.id)).error?.message).toBe("profile_incomplete");
    expect((await nouveau.db.rpc("create_post", { p_body: "x", p_visibility: "public" })).error?.message).toBe("profile_incomplete");
  });
});

describe("visibilité des publications", () => {
  it("respecte public / abonnés / moi uniquement", async () => {
    const [pub, abo, moi] = [await createPost(awa, "a"), await createPost(awa, "b", "followers"), await createPost(awa, "c", "private")];
    expect([await canSee(lina, pub), await canSee(lina, abo), await canSee(lina, moi)]).toEqual([true, false, false]);
    await lina.db.from("follows").insert({ follower_id: lina.id, following_id: awa.id });
    expect([await canSee(lina, abo), await canSee(lina, moi)]).toEqual([true, false]);
    expect(await canSee(awa, moi)).toBe(true);
  });

  it("compte privé : rien n'est visible avant acceptation", async () => {
    const prive = await createMember("prive");
    await prive.db.from("profiles").update({ is_private: true }).eq("id", prive.id);
    const post = await createPost(prive, "secret");
    expect(await canSee(issa, post)).toBe(false);
    // Tenter de s'auto-accepter
    expect((await issa.db.from("follows").insert({ follower_id: issa.id, following_id: prive.id, status: "accepted" })).error).not.toBeNull();
    expect((await issa.db.from("follows").insert({ follower_id: issa.id, following_id: prive.id })).error).toBeNull();
    await issa.db.from("follows").update({ status: "accepted" }).eq("following_id", prive.id);
    expect(await canSee(issa, post)).toBe(false);
    await prive.db.from("follows").update({ status: "accepted" }).eq("follower_id", issa.id);
    expect(await canSee(issa, post)).toBe(true);
    const { data } = await admin.from("profiles").select("followers_count").eq("id", prive.id).single();
    expect(data?.followers_count).toBe(1);
  });

  it("protège réactions et commentaires des publications invisibles", async () => {
    const moi = await createPost(awa, "privé", "private");
    expect((await issa.db.from("reactions").insert({ post_id: moi, user_id: issa.id, type: "love" })).error).not.toBeNull();
    expect((await issa.db.from("comments").insert({ post_id: moi, author_id: issa.id, body: "x" })).error).not.toBeNull();
  });

  it("interdit de publier, commenter ou réagir au nom d'autrui", async () => {
    const post = await createPost(awa, "x");
    expect((await issa.db.from("posts").insert({ author_id: awa.id, body: "faux" })).error).not.toBeNull();
    expect((await issa.db.from("comments").insert({ post_id: post, author_id: awa.id, body: "faux" })).error).not.toBeNull();
    expect((await issa.db.from("reactions").insert({ post_id: post, user_id: awa.id, type: "love" })).error).not.toBeNull();
    await issa.db.from("posts").delete().eq("id", post);
    expect(await canSee(awa, post)).toBe(true);
  });
});

describe("interactions", () => {
  it("donne le détail des réactions, seulement à qui voit la publication", async () => {
    const post = await createPost(awa, "détail", "followers");
    await admin.from("reactions").insert([
      { post_id: post, user_id: awa.id, type: "fire" },
      { post_id: post, user_id: issa.id, type: "like" },
    ]);
    const counts = async (m: Member) => (await m.db.from("posts").select("reaction_counts").eq("id", post)).data;
    expect(await counts(awa)).toEqual([{ reaction_counts: { fire: 1, like: 1 } }]);
    expect(await counts(issa)).toEqual([]);
  });
  it("tient les compteurs à jour et limite à une réaction par membre", async () => {
    const post = await createPost(awa, "compteurs");
    await issa.db.from("reactions").insert({ post_id: post, user_id: issa.id, type: "love" });
    expect((await issa.db.from("reactions").insert({ post_id: post, user_id: issa.id, type: "wow" })).error?.code).toBe("23505");
    const c = await issa.db.from("comments").insert({ post_id: post, author_id: issa.id, body: "Bravo" }).select("id").single();
    const r = await awa.db.from("comments").insert({ post_id: post, author_id: awa.id, parent_id: c.data!.id, body: "Merci" }).select("id").single();
    expect(r.error).toBeNull();
    // Pas de réponse à une réponse, ni à un commentaire d'une autre publication.
    expect((await awa.db.from("comments").insert({ post_id: post, author_id: awa.id, parent_id: r.data!.id, body: "x" })).error?.message).toBe("invalid_parent");
    const read = async () => (await awa.db.from("posts").select("reactions_count,comments_count").eq("id", post).single()).data;
    expect(await read()).toEqual({ reactions_count: 1, comments_count: 2 });
    await awa.db.from("comments").delete().eq("id", c.data!.id); // l'auteur de la publication modère
    await issa.db.from("reactions").delete().eq("post_id", post);
    expect(await read()).toEqual({ reactions_count: 0, comments_count: 0 });
  });

  it("le blocage coupe tout dans les deux sens", async () => {
    const [a, b] = await Promise.all([createMember("bloqueur"), createMember("bloque")]);
    await b.db.from("follows").insert({ follower_id: b.id, following_id: a.id });
    const [pa, pb] = [await createPost(a, "a"), await createPost(b, "b")];
    await a.db.from("blocks").insert({ blocker_id: a.id, blocked_id: b.id });
    expect([await canSee(b, pa), await canSee(a, pb)]).toEqual([false, false]);
    expect((await b.db.from("profiles").select("id").eq("id", a.id)).data).toEqual([]);
    expect((await b.db.from("follows").select("*")).data).toEqual([]);
    expect((await b.db.from("follows").insert({ follower_id: b.id, following_id: a.id })).error).not.toBeNull();
  });

  it("limite les publications en rafale", async () => {
    const spam = await createMember("spam");
    for (let i = 0; i < 20; i++) await createPost(spam, `n°${i}`);
    expect((await spam.db.rpc("create_post", { p_body: "de trop", p_visibility: "public" })).error?.message).toBe("rate_limited");
  });
});

describe("fil et recherche", () => {
  it("pagine sans doublon", async () => {
    const auteur = await createMember("auteur");
    for (let i = 0; i < 5; i++) await createPost(auteur, `p${i}`);
    const p1 = (await auteur.db.rpc("feed", { p_mode: "following", p_limit: 3 })).data!;
    const last = p1.at(-1);
    const p2 = (await auteur.db.rpc("feed", { p_mode: "following", p_limit: 3, p_before: last.created_at, p_before_id: last.id })).data!;
    expect([...p1, ...p2].map((p) => p.body)).toEqual(["p4", "p3", "p2", "p1", "p0"]);
  });
  it("trouve sans accents ni majuscules et neutralise les caractères spéciaux", async () => {
    await awa.db.from("profiles").update({ display_name: "Aïssata Ouédraogo" }).eq("id", awa.id);
    const ids = async (q: string) => ((await issa.db.rpc("search_profiles", { p_query: q })).data ?? []).map((p: { id: string }) => p.id);
    expect(await ids("AISSATA oued")).toContain(awa.id);
    expect(await ids("%")).toEqual([]);
    expect(await ids("' or 1=1 --")).toEqual([]);
  });
});

describe("fichiers", () => {
  it("une image suit la visibilité de sa publication", async () => {
    const path = `${awa.id}/${crypto.randomUUID()}.webp`;
    expect((await awa.db.storage.from("post-media").upload(path, pixel)).error).toBeNull();
    const media = [{ path, width: 10, height: 10 }];
    // Issa ne peut ni lire l'image orpheline, ni se l'approprier, ni écrire chez Awa.
    expect((await issa.db.storage.from("post-media").download(path)).error).not.toBeNull();
    expect((await issa.db.rpc("create_post", { p_body: "", p_visibility: "public", p_media: media })).error?.message).toBe("invalid_media");
    expect((await issa.db.storage.from("post-media").upload(`${awa.id}/x.webp`, pixel)).error).not.toBeNull();

    const post = await createPost(awa, "", "private", media);
    expect((await issa.db.storage.from("post-media").download(path)).error).not.toBeNull();
    await awa.db.from("posts").update({ visibility: "public" }).eq("id", post);
    expect((await issa.db.storage.from("post-media").download(path)).error).toBeNull();
    await issa.db.storage.from("post-media").remove([path]);
    expect((await awa.db.storage.from("post-media").download(path)).error).toBeNull();
  });
});

describe("suppression de compte", () => {
  it("efface toutes les données du membre et de lui seul", async () => {
    const parti = await createMember("parti");
    const post = await createPost(parti, "adieu");
    await issa.db.from("comments").insert({ post_id: post, author_id: issa.id, body: "?" });
    const postAwa = await createPost(awa, "reste");
    await parti.db.from("comments").insert({ post_id: postAwa, author_id: parti.id, body: "salut" });
    expect((await parti.db.rpc("delete_my_account")).error).toBeNull();
    expect((await admin.from("profiles").select("id").eq("id", parti.id)).data).toEqual([]);
    expect((await admin.from("posts").select("id").eq("id", post)).data).toEqual([]);
    expect((await awa.db.from("posts").select("comments_count").eq("id", postAwa).single()).data?.comments_count).toBe(0);
    expect((await parti.db.auth.signInWithPassword({ email: parti.email, password: "Test-velora-2026" })).error).not.toBeNull();
  });
});
