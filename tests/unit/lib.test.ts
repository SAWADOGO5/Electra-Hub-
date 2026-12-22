import { describe, expect, it } from "vitest";
import { friendlyError } from "@/lib/errors";
import { countries, timeAgo } from "@/lib/locale";
import { REACTIONS, topReactions, withMine } from "@/components/posts/reactions";
import { ageOn, onboardingSchema, postSchema, reactionSchema, safePath, usernameSchema } from "@/lib/validation";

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
