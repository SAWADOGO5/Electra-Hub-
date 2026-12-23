import { moneyLabel } from "@/lib/market";
import { describe, expect, it } from "vitest";
import { friendlyError } from "@/lib/errors";
import { countries, timeAgo } from "@/lib/locale";
import { REACTIONS, topReactions, withMine } from "@/components/posts/reactions";
import { phoneLabel, priceLabel } from "@/lib/promotion";
import { NOTIFICATION_TEXT, pushMessage, type NotificationType } from "../../supabase/functions/push/message";
import { toInternational } from "@/lib/phone";
import { adPaymentSchema, ageOn, listingSchema, paymentSettingsSchema, onboardingSchema, postSchema, reactionSchema, safePath, usernameSchema } from "@/lib/validation";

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
  it("refuse les dates impossibles et les moins de 13 ans", () => {
    const base = { username: "awa", display_name: "Awa", country: "BF", language: "fr" };
    expect(onboardingSchema.safeParse({ ...base, birth_date: "1995-05-20" }).success).toBe(true);
    for (const birth_date of ["1995-02-31", "", "1800-01-01", new Date().toISOString().slice(0, 10)])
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
  const base = { holder: "A", orange: "+226 70 12 34 56", moov: "", price_1: "500", price_3: "1 200", price_7: "2500", price_14: "4500", price_30: "9000" };
  it("nettoie numéros, prix et références", () => {
    const ok = paymentSettingsSchema.parse({ ...base, enabled: "on" });
    expect([ok.orange, ok.price_3]).toEqual(["70123456", "1200"]);
    expect(paymentSettingsSchema.safeParse({ ...base, orange: "7012" }).success).toBe(false);
    expect(paymentSettingsSchema.safeParse({ ...base, price_1: "", enabled: "on" }).success).toBe(false);
    expect(paymentSettingsSchema.safeParse({ ...base, price_1: "" }).success).toBe(true);
    const id = "7d9f3c1e-2b4a-4c6d-8e0f-1a2b3c4d5e6f";
    expect(adPaymentSchema.parse({ id, operator: "moov", reference: " pp2612.22 31.a1 " }).reference).toBe("PP2612.2231.A1");
    expect(adPaymentSchema.safeParse({ id, operator: "carte", reference: "PP2612.2231" }).success).toBe(false);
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
    const price = (v: string) => listingSchema.shape.price.safeParse(v).data;
    expect(price("12 500")).toBe(12500);
    expect(price("1.250.000")).toBe(1250000);
    for (const wrong of ["", "-5", "12,5", "12.50", "cher", "9999999999"]) expect(price(wrong)).toBeUndefined();
  });
});
