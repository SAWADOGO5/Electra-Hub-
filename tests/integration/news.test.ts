import { beforeAll, describe, expect, it } from "vitest";
import { admin, createMember, visitor, type Member } from "../helpers";

let awa: Member;
beforeAll(async () => {
  awa = await createMember("awa");
});

const day = (ago = 0) => new Date(Date.now() - ago * 86_400_000).toUTCString().slice(5, 25) + " +0000";
const item = (title: string, link: string, at = day()) => `<item><title>${title}</title><link>${link}</link><pubDate>${at}</pubDate></item>`;
/** Importe un titre et le relit comme un membre. */
async function read(title: string, link: string, at?: string) {
  const { error } = await admin.rpc("news_import", { p_feed: item(title, link, at) });
  expect(error).toBeNull();
  return (await awa.db.from("news").select("title,source,topic").eq("url", link).maybeSingle()).data;
}
const id = () => crypto.randomUUID();

describe("actualités", () => {
  it("garde le titre, le média et le sujet", async () => {
    const cases = [
      [`L&#39;OM &amp; Rennes ${id()}`, "https://www.footmercato.net/", "Foot Mercato", "football"],
      [`Coupe de France : le derby ${id()}`, "https://www.franceinfo.fr/", "Franceinfo", "football"],
      [`Coupe du monde de rugby ${id()}`, "https://www.franceinfo.fr/", "Franceinfo", "sport"],
      [`Burkina Faso : la récolte ${id()}`, "https://www.franceinfo.fr/", "Franceinfo", "afrique"],
      [`Cote d&#39;Ivoire : la récolte ${id()}`, "https://fr.allafrica.com/", "allAfrica", "afrique"],
      [`Une rentrée scolaire réussie ${id()}`, "https://lefaso.net/", "Lefaso.net", "afrique"],
      [`Les colis de Noël ${id()}`, "https://www.franceinfo.fr/", "Franceinfo", "une"],
    ] as const;
    for (const [title, site, source, topic] of cases)
      expect(await read(title, `${site}article/${id()}`)).toEqual({ title: title.replace("&#39;", "'").replace("&amp;", "&"), source, topic });
  });
  it("refuse les sites inconnus ou imités, les adresses dangereuses, les vieux titres et les pages qui ne sont pas des articles", async () => {
    const good = `https://www.footmercato.net/article/${id()}`;
    for (const link of [`https://footmercato.net.evil.com/${id()}`, `https://fauxfootmercato.net/${id()}`, `http://www.footmercato.net/${id()}`, `https://evil.com/?https://www.footmercato.net/${id()}`, "javascript:alert(1)//www.footmercato.net", "https://www.footmercato.net/", `https://www.france24.com/en/${id()}`])
      expect(await read(`Un titre assez long ${id()}`, link), link).toBeNull();
    expect(await read("Court", good)).toBeNull();
    expect(await read(`Le direct en podcast ${id()}`, good)).toBeNull();
    for (const [title, link] of [
      [`Code promo : bonus de 10 000 F ${id()}`, good],
      [`Décès de X : remerciements et faire-part ${id()}`, good],
      [`Un article de mars 2018 ${id()}`, `https://lanouvelletribune.info/2018/03/un-article-de-mars-${id()}`],
      [`La page d'un auteur ${id()}`, `https://www.lapresse.tn/author/${id()}`],
      [`Toutes les infos du football ${id()}`, "https://www.foot01.com/foot-mondial"],
    ] as const)
      expect(await read(title, link), title).toBeNull();
    expect(await read(`Un vieux titre du mois dernier ${id()}`, good, day(30))).toBeNull();
    expect((await admin.rpc("news_import", { p_feed: "réponse abîmée" })).data).toBe(0);
    expect(await read(`Le même lien, correct ${id()}`, good)).not.toBeNull();
  });
  it("ne montre pas deux fois le même titre et efface après trois jours", async () => {
    const title = `Un seul titre ${id()}`;
    const [first, second] = [`https://www.footmercato.net/un/${id()}`, `https://www.footmercato.net/deux/${id()}`];
    expect(await read(title, first)).not.toBeNull();
    expect(await read(title, second)).toBeNull();
    await admin.from("news").update({ published_at: new Date(Date.now() - 4 * 86_400_000).toISOString() }).eq("url", first);
    expect(await read(`Un autre titre ${id()}`, second)).not.toBeNull();
    expect((await awa.db.from("news").select("url").eq("url", first)).data).toEqual([]);
  });
  it("personne ne peut écrire, et un visiteur ne lit rien", async () => {
    const row = { url: `https://evil.com/${id()}`, title: "Une fausse actualité", source: "RFI", topic: "une", published_at: new Date().toISOString() };
    for (const db of [awa.db, visitor()]) {
      expect((await db.from("news").insert(row)).error?.code).toBe("42501");
      expect((await db.from("news").delete().neq("url", "")).error?.code).toBe("42501");
      expect((await db.rpc("news_import", { p_feed: "" })).error).not.toBeNull();
    }
    expect((await visitor().from("news").select("url")).error?.code).toBe("42501");
  });
  it("l'image se lit, mais les fonctions qui la cherchent sont fermées", async () => {
    const args = { p_secret: "0".repeat(64) };
    for (const [name, more] of [["news_images_due", {}], ["news_images_save", { p_items: [] }]] as const) {
      expect((await awa.db.rpc(name, { ...args, ...more })).error?.code).toBe("42501");
      expect((await admin.rpc(name, { ...args, ...more })).error?.message).toBe("forbidden");
    }
    const url = `https://www.footmercato.net/article/${id()}`;
    await read(`Un titre avec une image ${id()}`, url);
    for (const image of ["http://exemple.com/a.jpg", "https://127.0.0.1/a.jpg", "https://localhost/a.jpg", "javascript:alert(1)"])
      expect((await admin.from("news").update({ image }).eq("url", url)).error?.code, image).toBe("23514");
    expect((await admin.from("news").update({ image: "https://exemple.com/a.jpg" }).eq("url", url)).error).toBeNull();
    expect((await awa.db.from("news").select("image").eq("url", url).single()).data).toEqual({ image: "https://exemple.com/a.jpg" });
  });
});
