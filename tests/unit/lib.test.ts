import { deviceName } from "@/lib/device";
import { decodeDisplay, encodeDisplay } from "@/lib/display";
import { moneyLabel, unitPrice } from "@/lib/market";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isBreached } from "@/lib/breached";
import { HELP } from "@/lib/help";
import { searchHelp } from "@/lib/help-search";
import { isOwnLink, linkThrough, linkWarnings, parseLink } from "@/lib/links";
import { friendlyError } from "@/lib/errors";
import { countries, timeAgo } from "@/lib/locale";
import { REACTIONS, topReactions, withMine } from "@/components/posts/reactions";
import { paymentCode, phoneLabel, priceLabel } from "@/lib/promotion";
import { NOTIFICATION_TEXT, pushMessage, type NotificationType } from "../../supabase/functions/push/message";
import { toInternational } from "@/lib/phone";
import { adPaymentSchema, ageOn, listingSchema, resellSchema, paymentSettingsSchema, onboardingSchema, postSchema, reactionSchema, profileSchema, safePath, toLink, usernameSchema } from "@/lib/validation";

describe("présentation", () => {
  it("adresses complétées ou refusées", () => {
    expect(toLink(" maboutique.com ")).toBe("https://maboutique.com/");
    expect(toLink("http://site.bf/a?b=1")).toBe("http://site.bf/a?b=1");
    expect(toLink("site.bf:8080/x")).toBe("https://site.bf:8080/x");
    for (const ko of ["javascript:alert(1)", "data:text/html,x", "mailto:a@b.c", "boutique", "ma boutique.com", `a.com/${"x".repeat(300)}`]) expect(toLink(ko), ko).toBeNull();
  });
  it("compétences, services et liens", () => {
    const read = (extra: object) => profileSchema.safeParse({ username: "awa", display_name: "Awa", bio: "", country: "BF", language: "fr", ...extra });
    expect(read({}).data).toMatchObject({ skills: [], services: [], links: [] });
    const rows = (label: string, url: string) => JSON.stringify([{ label, url }, { label: " ", url: "" }]);
    expect(read({ skills: "couture, , broderie,couture", services: rows("Retouches", ""), links: rows("", "www.awa.com") }).data).toMatchObject({
      skills: ["couture", "broderie"],
      services: [{ label: "Retouches", url: "" }],
      links: [{ label: "awa.com", url: "https://www.awa.com/" }],
    });
    for (const ko of [{ services: rows("", "a.com") }, { links: rows("Site", "") }, { links: rows("Site", "javascript:x") }, { links: "{" }, { links: "[1]" }, { skills: "a,b,c,d,e,f,g,h,i,j,k" }]) expect(read(ko).success, JSON.stringify(ko)).toBe(false);
  });
});

describe("validation", () => {
  it("noms d'utilisateur", () => {
    for (const ok of ["awa", "awa.t_9", " AWA "]) expect(usernameSchema.safeParse(ok).success).toBe(true);
    for (const ko of ["ab", ".awa", "awa_", "aïssata", "a b c", "a".repeat(31)]) expect(usernameSchema.safeParse(ko).success).toBe(false);
  });
  it("calcule l'âge au jour près", () => {
    const today = new Date("2026-12-22T00:00:00Z");
    expect(ageOn("2013-12-22", today)).toBe(13);
    expect(ageOn("2013-12-23", today)).toBe(12);
  });
  it("refuse les dates impossibles et les moins de 18 ans", () => {
    const base = { username: "awa", display_name: "Awa", country: "BF", language: "fr" };
    expect(onboardingSchema.safeParse({ ...base, birth_date: "1995-05-20" }).success).toBe(true);
    // Né il y a 18 ans aujourd'hui : accepté. Un jour plus tard : refusé.
    const eighteen = new Date();
    eighteen.setUTCFullYear(eighteen.getUTCFullYear() - 18);
    const day = (offset: number) => new Date(eighteen.getTime() + offset * 864e5).toISOString().slice(0, 10);
    expect(onboardingSchema.safeParse({ ...base, birth_date: day(0) }).success).toBe(true);
    for (const birth_date of ["1995-02-31", "", "1800-01-01", day(1), new Date().toISOString().slice(0, 10)])
      expect(onboardingSchema.safeParse({ ...base, birth_date }).success).toBe(false);
  });
  it("refuse une publication vide", () => {
    expect(postSchema.safeParse({ body: "  ", visibility: "public", media: [] }).success).toBe(false);
  });
  it("bloque les redirections vers l'extérieur", () => {
    expect(safePath("/publication/1")).toBe("/publication/1");
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", null]) expect(safePath(bad)).toBe("/fil");
  });
});

describe("affichage", () => {
  it("dates relatives", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    expect(timeAgo("2026-12-22T11:59:30Z", now)).toBe("à l'instant");
    expect(timeAgo("2026-12-22T09:00:00Z", now)).toBe("3 h");
    expect(timeAgo("2026-12-22T12:00:05Z", now)).toBe("à l'instant");
  });
  it("pays traduits", () => expect(countries().find((c) => c.code === "BF")?.label).toBe("Burkina Faso"));
  it("n'expose jamais une erreur technique", () => {
    expect(friendlyError({ message: 'relation "x" does not exist', code: "42P01" })).toMatch(/^Une erreur est survenue/);
  });
});

describe("réactions", () => {
  it("connaît exactement les mêmes que la validation", () => {
    expect(REACTIONS.map((r) => r.type).sort()).toEqual([...reactionSchema.options].sort());
  });
  it("met à jour les totaux et classe les plus données", () => {
    const counts = withMine({ love: 2, fire: 3, sad: 1 }, "sad", "love");
    expect(counts).toEqual({ love: 3, fire: 3, sad: 0 });
    expect(topReactions(counts).map((r) => r.type)).toEqual(["love", "fire"]);
    expect(topReactions(withMine({}, null, null))).toEqual([]);
  });
});

describe("paiement manuel", () => {
  const base = { orange_code: "*144*2*1*NUMERO*MONTANT#", moov_code: "*555#", wave: "70 00 00 01", holder: "A", orange: "+226 70 12 34 56", moov: "", badge: "15 000", shop_month: "2 500", shop_year: "25000", price_1: "500", price_3: "1 200", price_7: "2500", price_14: "4500", price_30: "9000" };
  it("nettoie numéros, prix et références", () => {
    const ok = paymentSettingsSchema.parse({ ...base, enabled: "on" });
    expect([ok.orange, ok.price_3]).toEqual(["70123456", "1200"]);
    expect(paymentSettingsSchema.safeParse({ ...base, orange: "7012" }).success).toBe(false);
    expect(paymentSettingsSchema.safeParse({ ...base, badge: "15 000", price_1: "", enabled: "on" }).success).toBe(false);
    expect(paymentSettingsSchema.safeParse({ ...base, badge: "15 000", price_1: "" }).success).toBe(true);
    expect(paymentSettingsSchema.safeParse({ ...base, shop_year: "" }).success).toBe(false);
    const id = "7d9f3c1e-2b4a-4c6d-8e0f-1a2b3c4d5e6f";
    const paid = { id, operator: "wave", reference: " pp2612.22 31.a1 ", first_name: " Awa ", last_name: "Traoré", phone: "+226 70 11 22 33", proof: `${id}/${id}.webp` };
    expect(adPaymentSchema.parse(paid)).toMatchObject({ reference: "PP2612.2231.A1", first_name: "Awa", phone: "70112233" });
    for (const wrong of [{ operator: "carte" }, { first_name: " " }, { phone: "" }, { proof: "" }, { proof: "../secret.webp" }]) {
      expect(adPaymentSchema.safeParse({ ...paid, ...wrong }).success).toBe(false);
    }
  });
  it("prépare le code à composer et refuse un code douteux", () => {
    expect(paymentCode(paymentSettingsSchema.parse(base).orange_code, "70000000", 1200)).toBe("*144*2*1*70000000*1200#");
    expect(paymentSettingsSchema.safeParse({ ...base, orange_code: "70123456" }).success).toBe(false);
  });
  it("affiche montants et numéros lisiblement", () => {
    expect([priceLabel(500), priceLabel(1200000)]).toEqual(["500\u00a0FCFA", "1\u00a0200\u00a0000\u00a0FCFA"]);
    expect(phoneLabel("70123456")).toBe("70 12 34 56");
  });
});

describe("numéros de téléphone", () => {
  it("comprend l'écriture locale et internationale", () => {
    for (const v of ["70 12 34 56", "+226 70123456", "0022670123456", "+226-70-12-34-56"]) expect(toInternational(v, "BF")).toBe("+22670123456");
    expect(toInternational("06 12 34 56 78", "FR")).toBe("+33612345678");
    for (const v of ["", "123", "bonjour", "+999 1234567"]) expect(toInternational(v, "BF")).toBeNull();
  });
});

describe("notifications du téléphone", () => {
  it("a un texte et un lien interne pour chaque type, sans contenu privé", () => {
    for (const type of Object.keys(NOTIFICATION_TEXT) as NotificationType[]) {
      const actor = type.startsWith("follow") || type.startsWith("admin_") || ["reaction", "comment", "reply"].includes(type) ? { username: "awa", display_name: "Awa" } : null;
      const m = pushMessage({ type, actor, post_id: null });
      expect(m.url).toMatch(/^\/[a-z]/);
      expect(m.body).toBe(`${actor ? "Awa " : ""}${NOTIFICATION_TEXT[type]}`);
    }
    expect(pushMessage({ type: "group_message", actor: { username: "awa", display_name: "Awa" }, post_id: null, group: { id: "g1", name: "Famille" } })).toMatchObject({
      body: "Awa a écrit dans « Famille ».",
      url: "/groupes/g1",
    });
    expect(pushMessage({ type: "comment", actor: { username: "awa", display_name: "Awa" }, post_id: "p1" }).url).toBe("/publication/p1");
  });
});

describe("prix du Marché", () => {
  it("affiche la monnaie et la gratuité", () => {
    expect(moneyLabel(0, "XOF")).toBe("Gratuit");
    expect(moneyLabel(12500, "XAF")).toBe("12\u00a0500\u00a0FCFA");
    expect(moneyLabel(20, "EUR")).toBe("20\u00a0€");
  });
  it("lit un prix écrit avec des espaces ou des points, et refuse le reste", () => {
    const price = (v: string) => resellSchema.shape.price.safeParse(v).data;
    expect(price("12 500")).toBe(12500);
    expect(price("1.250.000")).toBe(1250000);
    for (const wrong of ["", "-5", "12,5", "12.50", "cher", "9999999999"]) expect(price(wrong)).toBeUndefined();
  });
});

describe("produits de boutique", () => {
  const base = { title: "Pagne", description: "", price: "5 000", currency: "XOF", category: "fashion", condition: "", country: "BF", city: "Bobo" };
  it("lit les prix par quantité, et accepte une annonce simple", () => {
    expect(listingSchema.parse(base)).toMatchObject({ page_id: null, stock: null, min_quantity: 1, tiers: [], resale: false });
    const p = listingSchema.parse({ ...base, stock: "1 000", min_quantity: "2", resale: "on", tier_quantity_1: "10", tier_price_1: "4 500", tier_quantity_3: "50", tier_price_3: "4000" });
    expect(p).toMatchObject({ stock: 1000, min_quantity: 2, resale: true, tiers: [{ quantity: 10, price: 4500 }, { quantity: 50, price: 4000 }] });
    expect(Object.keys(p).some((k) => k.startsWith("tier_"))).toBe(false);
    expect([1, 10, 49, 50].map((n) => unitPrice(p, n))).toEqual([5000, 4500, 4500, 4000]);
    for (const wrong of [{ tier_quantity_1: "10" }, { tier_quantity_1: "10", tier_price_1: "5000" }, { tier_quantity_1: "1", tier_price_1: "4000" }, { stock: "-1" }, { min_quantity: "x" }])
      expect(listingSchema.safeParse({ ...base, ...wrong }).success).toBe(false);
  });
});

describe("aide instantanée", () => {
  it("comprend les mots des membres, sans accents et avec des fautes", () => {
    const cases: [string, string][] = [
      ["Je veux vendre mon téléphone", "Comment vendre un article ?"],
      ["mot de passe oublier", "J'ai oublié mon mot de passe"],
      ["j'arrive pas a me connecter", "J'ai oublié mon mot de passe"],
      ["On m'a arnaqué", "Comment acheter sans me faire arnaquer ?"],
      ["Mettre mon compte en privé", "Comment rendre mon compte privé ?"],
      ["je ne reçois pas l'email", "Je n'ai pas reçu l'e-mail d'inscription"],
      ["suprimer mon compte", "Comment récupérer mes données ou supprimer mon compte ?"],
      ["envoyer un vocal", "Comment envoyer un message vocal ?"],
      ["comment faire une pub", "Comment booster une publication et payer la publicité ?"],
      ["booster ma publication", "Comment booster une publication et payer la publicité ?"],
      ["changer ma photo de profil", "Comment changer mon nom, ma photo ou ma couverture ?"],
      ["modifier les photos de ma publication", "Comment modifier une publication ?"],
      ["quelqu'un m'insulte", "Quelqu'un me dérange. Que faire ?"],
      ["mon annonce est refusée", "Pourquoi mon annonce est refusée ou en vérification ?"],
      ["télécharger l'application", "Comment installer VELORA sur mon téléphone ?"],
      ["on me demande un code", "Quelqu'un me demande un code ou m'envoie un lien bizarre"],
    ];
    expect(cases.map(([q]) => [q, searchHelp(q)[0]?.question])).toEqual(cases);
  });
  it("retrouve chaque question, et se tait quand elle ne sait pas", () => {
    for (const { question } of HELP) expect(searchHelp(question)[0]?.question).toBe(question);
    for (const q of ["", "???", "bonjour", "quelle est la capitale du Mali", "recette du tô"]) expect(searchHelp(q)).toEqual([]);
  });
});

describe("liens écrits par les membres", () => {
  const warn = (v: string) => linkWarnings(parseLink(v)!).length;
  it("passent par la page d'alerte, sauf vers VELORA", () => {
    expect(linkThrough("https://evil.com/a?b=1")).toBe("/lien?vers=https%3A%2F%2Fevil.com%2Fa%3Fb%3D1");
    expect(isOwnLink(parseLink("http://localhost:3000/marche")!)).toBe(true);
    for (const v of ["https://veloraafrica.vercel.app/fil", "https://velora-khaki-three.vercel.app/fil"]) expect([isOwnLink(parseLink(v)!), warn(v)]).toEqual([true, 0]);
    expect(isOwnLink(parseLink("https://veloraafrica.vercel.app.evil.com/")!)).toBe(false);
    for (const v of ["http://localhost:3000@evil.com/", "http://localhost.evil.com:3000/", "https://localhost:3000/"]) expect(isOwnLink(parseLink(v)!)).toBe(false);
  });
  it("signale les adresses trompeuses et refuse le code", () => {
    for (const v of ["https://velora-gagner.com", "https://velora-africa.vercel.app", "https://orange.com@evil.com", "http://192.168.1.1/x", "https://xn--fcebook-8va.com", "https://bit.ly/x", "http://site.bf"]) expect(warn(v)).toBeGreaterThan(0);
    expect(warn("https://lefaso.net/")).toBe(0);
    for (const v of ["javascript:alert(1)", "data:text/html,x", "bonjour", ["https://a.b"], undefined]) expect(parseLink(v)).toBeNull();
  });
});

describe("mots de passe volés", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("n'envoie que cinq caractères de l'empreinte, et laisse passer en cas de panne", async () => {
    // Empreinte SHA-1 de « password ».
    const fetch = vi.fn(async (url: string) => new Response(url.endsWith("5BAA6") ? "0018A45C4D1DEF81644B54AB7F969B88D65:0\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:42" : ""));
    vi.stubGlobal("fetch", fetch);
    expect(await isBreached("password")).toBe(true);
    expect(fetch.mock.calls[0]![0]).toBe("https://api.pwnedpasswords.com/range/5BAA6");
    expect(await isBreached("autre phrase longue")).toBe(false);
    vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
    expect(await isBreached("password")).toBe(false);
  });
});

describe("application Play Store", () => {
  it("n'affiche pas l'aide sur le paiement", () => {
    expect(searchHelp("comment faire une pub")[0]?.web).toBe(true);
    expect(searchHelp("comment faire une pub", true).some((e) => e.web)).toBe(false);
  });
});

describe("appareils et affichage", () => {
  it("reconnaît le navigateur et le système", () => {
    expect(deviceName("Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36")).toBe("Chrome sur Android");
    expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toBe("Safari sur iPhone");
    expect(deviceName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0")).toBe("Edge sur Windows");
    expect(deviceName("node")).toBe("Appareil non reconnu");
    expect(deviceName(null)).toBe("Appareil non reconnu");
  });
  it("un cookie d'affichage abîmé redevient l'affichage normal", () => {
    const choice = { theme: "sombre", text_size: "grand", high_contrast: true, reduce_motion: false } as const;
    expect(decodeDisplay(encodeDisplay(choice))).toEqual(choice);
    const normal = { theme: "clair", text_size: "normal", high_contrast: false, reduce_motion: false };
    for (const bad of [undefined, "", "x.y.z", "\"><script>.grand2.2.2"]) expect(decodeDisplay(bad)).toEqual(normal);
  });
});
