import { describe, expect, it } from "vitest";
import { admin, createMember, visitor } from "../helpers";

describe("assistant d'aide", () => {
  it("compte les questions et s'arrête à quinze par heure", async () => {
    const awa = await createMember("awa");
    for (let i = 0; i < 15; i++) expect((await awa.db.rpc("use_assistant")).error).toBeNull();
    expect((await awa.db.rpc("use_assistant")).error?.message).toBe("rate_limited");
  });

  it("refuse un visiteur, un profil incomplet et un compte suspendu", async () => {
    expect((await visitor().rpc("use_assistant")).error).not.toBeNull();
    const nouveau = await createMember("nouveau", { complete: false });
    expect((await nouveau.db.rpc("use_assistant")).error?.message).toBe("profile_incomplete");
    const issa = await createMember("issa");
    expect((await admin.from("suspensions").insert({ user_id: issa.id, reason: "spam" })).error).toBeNull();
    expect((await issa.db.rpc("use_assistant")).error?.message).toBe("suspended");
  });
});
