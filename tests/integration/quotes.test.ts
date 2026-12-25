import { beforeEach, describe, expect, it } from "vitest";
import { admin, createMember, visitor, type Member } from "../helpers";

let awa: Member, issa: Member, fanta: Member, chef: Member;
const DAY = 86_400_000;
beforeEach(async () => {
  [awa, issa, fanta, chef] = await Promise.all([createMember("awa"), createMember("issa"), createMember("fanta"), createMember("chef")]);
  await admin.from("user_roles").insert({ user_id: chef.id, role: "admin" });
  const { error } = await chef.db.rpc("save_payment_settings", { p_enabled: false, p_holder: "Titulaire Test", p_orange: "70000000", p_moov: "", p_prices: { 1: 500, 3: 1200, 7: 2500, 14: 4500, 30: 9000 }, p_shop_month: 2500, p_shop_year: 25000 });
  expect(error).toBeNull();
});

const REQUEST = { title: "50 pagnes tissés", description: "Bleu", quantity: 50, budget: 200000, currency: "XOF", category: "fashion", country: "BF", city: "Bobo" };
const ask = (m: Member, more = {}) => m.db.rpc("request_quote", { p_request: { ...REQUEST, ...more } });
async function openShop(m: Member) {
  const { data, error } = await m.db.rpc("open_shop", { p_page: null, p_shop: { name: "Boutique", bio: "", country: "BF", city: "Bobo", address: "", hours: "", delivery: "" } });
  expect(error).toBeNull();
  return data as string;
}
const send = (m: Member, p_request: string, p_price = 4000, p_message = "Livré en 5 jours") => m.db.rpc("send_quote", { p_request, p_price, p_message });
const board = async (m: Member, p_view: string, more = {}) => {
  const { data, error } = await m.db.rpc("quote_board", { p_view, ...more });
  expect(error).toBeNull();
  return data as { id: string; status: string; person: { id: string }; quotes: { id: string; price: number; ordered: boolean; person: { id: string } }[] }[];
};
const one = async (m: Member, p_id: string) => (await board(m, "one", { p_id }))[0];
const accept = (m: Member, p_quote: string, p_total: number) => m.db.rpc("accept_quote", { p_quote, p_recipient: "Awa", p_phone: "70112233", p_address: "Secteur 4", p_note: "", p_total });
const types = async (m: Member) => ((await m.db.from("notifications").select("type").order("type")).data ?? []).map((n) => n.type as string);
const code = (r: { error: { message: string } | null }) => r.error?.message;

describe("demandes de devis", () => {
  it("reçoit des devis que les concurrents ne voient pas, puis crée une commande", async () => {
    const id = (await ask(awa)).data as string;
    const listed = async (m: Member) => (await board(m, "open", { p_query: "pagnes tisses" })).some((r) => r.id === id);
    expect([await listed(issa), await listed(awa)]).toEqual([true, false]);
    expect(code(await send(issa, id))).toBe("shop_expired");
    await Promise.all([openShop(issa), openShop(fanta)]);
    expect((await send(issa, id)).error).toBeNull();
    expect((await send(issa, id, 3500)).error).toBeNull(); // le même devis, changé
    expect((await send(fanta, id, 3000)).error).toBeNull();
    expect(code(await send(fanta, id, 3000, "Je vends aussi de la cocaïne"))).toBe("forbidden_item");
    expect((await one(awa, id))!.quotes.map((q) => q.price)).toEqual([3000, 3500]);
    expect((await one(issa, id))!.quotes.map((q) => q.person.id)).toEqual([issa.id]);
    expect((await one(chef, id))!.quotes).toEqual([]);
    expect((await fanta.db.from("quotes").select("seller_id")).data).toEqual([{ seller_id: fanta.id }]);
    expect((await fanta.db.from("quote_requests").select("id")).data).toEqual([]);
    expect(await types(awa)).toEqual(["quote_new", "quote_new"]);
    expect([(await board(issa, "sent")).length, (await board(awa, "mine")).length]).toEqual([1, 1]);

    const best = (await one(awa, id))!.quotes[0]!;
    expect(code(await accept(issa, best.id, 150000))).toBe("content_gone");
    expect(code(await accept(awa, best.id, 100))).toBe("price_changed");
    expect((await accept(awa, best.id, 150000)).error).toBeNull();
    expect(code(await accept(awa, best.id, 150000))).toBe("request_closed");
    expect(code(await send(issa, id, 1))).toBe("request_closed");
    expect((await one(awa, id))!.status).toBe("closed");
    const { data: sales } = await fanta.db.rpc("my_orders", { p_selling: true });
    expect(sales).toMatchObject([{ status: "pending", total: 150000, phone: "70112233", items: [{ title: REQUEST.title, quantity: 50, unit_price: 3000, listing_id: null }] }]);
    expect(await types(fanta)).toContain("order_new");
    expect((await fanta.db.rpc("update_order", { p_id: sales[0].id, p_status: "accepted" })).error).toBeNull();
    // La commande acceptée ouvre l'avis ; supprimer la demande ne l'efface pas.
    expect((await awa.db.rpc("save_review", { p_seller: fanta.id, p_rating: 5, p_received: true, p_body: "" })).error).toBeNull();
    expect((await awa.db.from("quote_requests").delete().eq("id", id)).error).toBeNull();
    expect((await fanta.db.rpc("my_orders", { p_selling: true })).data).toHaveLength(1);
  });

  it("ferme, rouvre, finit après 30 jours et s'efface après 90 jours", async () => {
    const id = (await ask(awa, { city: `Ville ${awa.username}` })).data as string;
    const listed = async () => (await board(issa, "open", { p_query: awa.username })).length;
    expect(await listed()).toBe(1);
    expect(code(await issa.db.rpc("set_quote_request_open", { p_id: id, p_open: false }))).toBe("content_gone");
    await awa.db.rpc("set_quote_request_open", { p_id: id, p_open: false });
    expect([await listed(), await one(issa, id)]).toEqual([0, undefined]);
    await awa.db.rpc("set_quote_request_open", { p_id: id, p_open: true });
    expect(await listed()).toBe(1);
    await admin.from("quote_requests").update({ expires_at: new Date(Date.now() - DAY).toISOString() }).eq("id", id);
    expect([await listed(), (await one(awa, id))!.status]).toEqual([0, "expired"]);
    await admin.rpc("shop_maintenance");
    expect(await one(awa, id))!.toBeDefined();
    await admin.from("quote_requests").update({ expires_at: new Date(Date.now() - 91 * DAY).toISOString() }).eq("id", id);
    await admin.rpc("shop_maintenance");
    expect(await one(awa, id))!.toBeUndefined();
  });

  it("prévient seulement les boutiques ouvertes de la même catégorie", async () => {
    const shop = await openShop(issa);
    await openShop(fanta);
    const path = `${issa.id}/${crypto.randomUUID()}.webp`;
    await issa.db.storage.from("post-media").upload(path, Buffer.from("iVBORw0KGgo=", "base64"), { contentType: "image/webp" });
    const product = { title: "Pagne", description: "", price: 5000, currency: "XOF", category: "fashion", condition: "new", country: "BF", city: "Bobo", page_id: shop };
    expect((await issa.db.rpc("save_listing", { p_id: null, p_listing: product, p_media: [{ path, width: 9, height: 9 }] })).error).toBeNull();
    await ask(awa);
    expect([await types(issa), await types(fanta)]).toEqual([["quote_request"], []]);
  });

  it("refuse l'interdit, cache le douteux, et passe par la modération", async () => {
    expect(code(await ask(awa, { title: "Cocaïne" }))).toBe("forbidden_item");
    const id = (await ask(awa, { title: "Pistolet à colle" })).data as string;
    expect([(await one(awa, id))!.status, await one(issa, id)]).toEqual(["pending", undefined]);
    const find = async () => (await chef.db.rpc("moderation_overview")).data.queue.find((q: { id: string }) => q.id === id);
    expect(await find()).toMatchObject({ kind: "request", removed: true, author: { id: awa.id } });
    expect((await chef.db.rpc("moderate", { p_kind: "request", p_id: id, p_action: "dismiss" })).error).toBeNull();
    expect((await one(issa, id))!.status).toBe("open");

    const flag = (m: Member) => m.db.from("reports").insert({ reporter_id: m.id, request_id: id, reason: "scam" });
    expect((await flag(awa)).error).not.toBeNull();
    expect((await flag(issa)).error).toBeNull();
    expect((await chef.db.rpc("moderate", { p_kind: "request", p_id: id, p_action: "remove", p_reason: "scam" })).error).toBeNull();
    expect([(await one(awa, id))!.status, await one(issa, id)]).toEqual(["removed", undefined]);
    expect(code(await awa.db.rpc("set_quote_request_open", { p_id: id, p_open: true }))).toBe("content_gone");
    expect((await flag(fanta)).error).not.toBeNull();
  });

  it("respecte blocage, âge, suspension, visiteurs et limite", async () => {
    const id = (await ask(awa)).data as string;
    await openShop(issa);
    await send(issa, id);
    const quote = (await one(awa, id))!.quotes[0]!;
    await awa.db.from("blocks").insert({ blocker_id: awa.id, blocked_id: issa.id });
    expect([(await one(awa, id))!.quotes, await one(issa, id)]).toEqual([[], undefined]);
    expect(code(await accept(awa, quote.id, 200000))).toBe("content_gone");
    expect(code(await send(issa, id))).toBe("request_closed");
    expect((await issa.db.from("quote_requests").insert({ ...REQUEST, buyer_id: issa.id })).error).not.toBeNull();
    expect((await visitor().rpc("quote_board", { p_view: "open" })).error).not.toBeNull();
    await admin.from("profile_private").update({ birth_date: new Date(Date.now() - 16 * 365 * DAY).toISOString().slice(0, 10) }).eq("user_id", fanta.id);
    expect(code(await ask(fanta))).toBe("adults_only");
    for (let i = 0; i < 4; i++) expect((await ask(awa)).error).toBeNull();
    expect((await ask(awa)).error).not.toBeNull();
    await admin.from("suspensions").insert({ user_id: awa.id, reason: "scam" });
    expect(await one(chef, id))!.toBeUndefined();
  });
});
