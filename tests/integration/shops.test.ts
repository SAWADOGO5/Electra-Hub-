import { beforeEach, describe, expect, it } from "vitest";
import { admin, createMember, visitor, type Member } from "../helpers";

let chef: Member, awa: Member, issa: Member, fanta: Member;
const PRICES = { 1: 500, 3: 1200, 7: 2500, 14: 4500, 30: 9000 };
const DAY = 86_400_000;
const setPrices = (month: number | null, year: number | null) =>
  chef.db.rpc("save_payment_settings", { p_enabled: false, p_holder: "Titulaire Test", p_orange: "70000000", p_moov: "", p_prices: PRICES, p_shop_month: month, p_shop_year: year });
beforeEach(async () => {
  [chef, awa, issa, fanta] = await Promise.all([createMember("chef"), createMember("awa"), createMember("issa"), createMember("fanta")]);
  await admin.from("user_roles").insert({ user_id: chef.id, role: "admin" });
  expect((await setPrices(2500, 25000)).error).toBeNull();
});

const openShop = (m: Member, name = "Boutique", p_page: string | null = null) =>
  m.db.rpc("open_shop", { p_page, p_shop: { name, bio: "Pagnes", country: "BF", city: "Bobo", address: "", hours: "", delivery: "À la réception" } });
const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
async function photo(m: Member) {
  const path = `${m.id}/${crypto.randomUUID()}.webp`;
  expect((await m.db.storage.from("post-media").upload(path, PHOTO, { contentType: "image/webp" })).error).toBeNull();
  return [{ path, width: 10, height: 10 }];
}
const FIELDS = { title: "Pagne tissé", description: "", price: 5000, currency: "XOF", category: "fashion", condition: "new", country: "BF", city: "Bobo" };
async function product(m: Member, page_id: string | null, more = {}) {
  const { data, error } = await m.db.rpc("save_listing", { p_id: null, p_listing: { ...FIELDS, page_id, ...more }, p_media: await photo(m) });
  expect(error).toBeNull();
  return data as string;
}
const sees = async (m: Member, id: string) => (await m.db.from("listings").select("id").eq("id", id)).data?.length === 1;
const stock = async (id: string) => (await admin.from("listings").select("stock").eq("id", id).single()).data?.stock;
const types = async (m: Member) => ((await m.db.from("notifications").select("type").order("type")).data ?? []).map((n) => n.type as string);
/** Fait finir l'abonnement en cours dans « days » jours. */
const setEnd = (m: Member, days: number) =>
  admin.from("shop_subscriptions").update({ starts_at: new Date(Date.now() - 60 * DAY).toISOString(), ends_at: new Date(Date.now() + days * DAY).toISOString(), ...(days < 0 ? { reminded_at: new Date(Date.now() - 7 * DAY).toISOString() } : {}) }).eq("user_id", m.id).eq("status", "active");
const cart = (m: Member, p_listing: string, p_quantity: number) => m.db.rpc("set_cart", { p_listing, p_quantity });
const order = (m: Member, p_listings: string[], p_total: number) =>
  m.db.rpc("place_order", { p_listings, p_recipient: "Issa", p_phone: "70112233", p_address: "Secteur 4, Bobo", p_note: "", p_total });
const update = (m: Member, p_id: string, p_status: string) => m.db.rpc("update_order", { p_id, p_status });

describe("abonnement d'une boutique", () => {
  it("offre un mois une seule fois, puis cache la boutique sans rien effacer", async () => {
    await setPrices(null, null);
    expect((await openShop(awa)).error?.message).toBe("shop_closed");
    expect((await chef.db.rpc("save_payment_settings", { p_enabled: false, p_holder: "T", p_orange: "70000000", p_moov: "", p_prices: PRICES, p_shop_month: 2500 })).error).not.toBeNull();
    await setPrices(2500, 25000);
    expect((await awa.db.rpc("shop_prices")).data).toEqual({ month: 2500, year: 25000 });
    const { data: shop } = await openShop(awa);
    expect((await openShop(awa, "Deuxième")).error?.message).toBe("shop_exists");
    const id = await product(awa, shop);
    expect([await sees(issa, id), (await issa.db.rpc("is_shop_open", { p_owner: awa.id })).data]).toEqual([true, true]);
    expect((await issa.db.rpc("market_shops", { p_query: "boutique bobo" })).data?.some((s: { id: string }) => s.id === shop)).toBe(true);

    await setEnd(awa, 3);
    await admin.rpc("shop_maintenance");
    await admin.rpc("shop_maintenance");
    expect(await types(awa)).toEqual(["shop_ending"]);
    await setEnd(awa, -0.0001);
    await admin.rpc("shop_maintenance");
    expect(await types(awa)).toEqual(["shop_ended", "shop_ending"]);
    expect([await sees(issa, id), await sees(awa, id)]).toEqual([false, true]);
    expect((await issa.db.rpc("market_shops", {})).data?.some((s: { id: string }) => s.id === shop)).toBe(false);
    expect((await cart(issa, id, 1)).error?.message).toBe("content_gone");
    expect((await issa.db.rpc("contact_seller", { p_listing: id, p_body: "Bonjour" })).error?.message).toBe("content_gone");
    expect((await awa.db.rpc("save_listing", { p_id: null, p_listing: { ...FIELDS, page_id: shop }, p_media: await photo(awa) })).error?.message).toBe("shop_expired");
    // Une petite annonce reste possible et visible ; fermer puis rouvrir ne redonne pas de mois gratuit.
    expect(await sees(issa, await product(awa, null))).toBe(true);
    expect((await awa.db.from("pages").delete().eq("id", shop)).error).toBeNull();
    expect((await openShop(awa)).error).toBeNull();
    expect((await awa.db.rpc("is_shop_open", { p_owner: awa.id })).data).toBe(false);
  });

  it("se paie, se vérifie par l'administrateur seul, et s'ajoute au temps restant", async () => {
    expect((await awa.db.rpc("request_shop_plan", { p_plan: "year" })).error?.message).toBe("page_gone");
    await openShop(awa);
    expect((await awa.db.rpc("request_shop_plan", { p_plan: "trial" })).error?.message).toBe("shop_closed");
    expect((await awa.db.rpc("request_shop_plan", { p_plan: "month" })).error).toBeNull();
    expect((await awa.db.rpc("request_shop_plan", { p_plan: "year" })).error).toBeNull(); // remplace le premier choix
    const due = async () => (await awa.db.from("shop_subscriptions").select("id,plan,amount").eq("status", "awaiting_payment")).data;
    const [sub] = (await due())!;
    expect([(await due())!.length, sub!.plan, sub!.amount]).toEqual([1, "year", 25000]);
    expect((await awa.db.rpc("payment_details", { p_id: sub!.id })).data.orange).toBe("70000000");
    expect((await issa.db.rpc("payment_details", { p_id: sub!.id })).data).toBeNull();
    const pay = async (m: Member) => {
      const p_proof = `${m.id}/${crypto.randomUUID()}.webp`;
      await m.db.storage.from("payment-proofs").upload(p_proof, PHOTO, { contentType: "image/webp" });
      return m.db.rpc("submit_ad_payment", { p_id: sub!.id, p_operator: "orange", p_reference: `PP${Math.floor(Math.random() * 1e12)}`, p_first_name: "Awa", p_last_name: "Traoré", p_phone: "70000001", p_proof });
    };
    expect((await pay(issa)).error?.message).toBe("content_gone");
    expect((await pay(awa)).error).toBeNull();
    expect((await awa.db.rpc("request_shop_plan", { p_plan: "month" })).error?.message).toBe("payment_in_review");
    expect(await types(chef)).toEqual(["admin_shop"]);
    const waiting = (await chef.db.rpc("admin_requests")).data.shops.find((s: { id: string }) => s.id === sub!.id);
    expect(waiting).toMatchObject({ plan: "year", amount: 25000, payment: { last_name: "Traoré" } });
    const decide = (m: Member, p_received: boolean, p_payment = waiting.payment.id) => m.db.rpc("decide_ad_payment", { p_payment, p_received });
    expect((await decide(awa, true)).error?.message).toBe("not_moderator");
    expect((await decide(chef, false)).error).toBeNull();
    expect(await types(awa)).toEqual(["shop_payment_missing"]);
    expect((await pay(awa)).error).toBeNull();
    const again = (await chef.db.rpc("admin_requests")).data.shops.find((s: { id: string }) => s.id === sub!.id).payment.id;
    expect((await decide(chef, true, again)).error).toBeNull();
    expect((await decide(chef, true, again)).error?.message).toBe("content_gone");
    const { data: last } = await awa.db.from("shop_subscriptions").select("ends_at,status").eq("id", sub!.id).single();
    expect(last!.status).toBe("active");
    expect((new Date(last!.ends_at).getTime() - Date.now()) / DAY).toBeGreaterThan(365 + 27); // mois gratuit gardé
    expect((await chef.db.rpc("admin_payment_settings")).data.payments.find((p: { id: string }) => p.id === again)).toMatchObject({ shop: true, status: "confirmed" });
    expect(await types(chef)).toEqual([]);
    expect((await issa.db.from("shop_subscriptions").select("id").eq("user_id", awa.id)).data).toEqual([]);
  });

  it("ne se contourne pas par une écriture directe", async () => {
    const { data: shop } = await openShop(awa);
    expect((await awa.db.from("shop_subscriptions").insert({ user_id: awa.id, plan: "year", amount: 1, status: "active" })).error).not.toBeNull();
    expect((await awa.db.from("shop_subscriptions").update({ ends_at: "2099-01-01" }).eq("user_id", awa.id)).error).not.toBeNull();
    const { data: page } = await issa.db.from("pages").insert({ owner_id: issa.id, name: "Page simple", category: "shop" }).select("id").single();
    expect((await issa.db.from("pages").update({ is_shop: true }).eq("id", page!.id)).error).not.toBeNull();
    expect((await issa.db.from("pages").insert({ owner_id: issa.id, name: "Fausse", category: "shop", is_shop: true })).error).not.toBeNull();
    for (const page_id of [page!.id, shop]) expect((await issa.db.rpc("save_listing", { p_id: null, p_listing: { ...FIELDS, page_id }, p_media: await photo(issa) })).error?.message).toBe("page_gone");
    // Une page existante devient une boutique et garde son nom.
    expect((await openShop(issa, "Autre nom", page!.id)).data).toBe(page!.id);
    expect((await issa.db.from("pages").select("name,is_shop").eq("id", page!.id).single()).data).toEqual({ name: "Page simple", is_shop: true });
    expect((await issa.db.rpc("shop_maintenance")).error).not.toBeNull();
  });
});

describe("produits et commandes", () => {
  it("calcule le prix de gros, suit le stock et ouvre l'avis", async () => {
    const { data: shop } = await openShop(awa);
    const bad = async (more: object) => (await awa.db.rpc("save_listing", { p_id: null, p_listing: { ...FIELDS, page_id: shop, ...more }, p_media: await photo(awa) })).error;
    expect(await bad({ tiers: [{ quantity: 10, price: 6000 }] })).not.toBeNull(); // plus cher en gros
    expect(await bad({ tiers: [{ quantity: 10, price: 4000 }, { quantity: 5, price: 3000 }] })).not.toBeNull();
    const id = await product(awa, shop, { stock: 20, min_quantity: 2, tiers: [{ quantity: 10, price: 4000 }] });
    const listed = async (p_kind: string) => ((await issa.db.rpc("market_listings", { p_kind, p_page: shop })).data ?? []).length;
    expect([await listed("gros"), await listed("revente")]).toEqual([1, 0]);

    expect((await cart(awa, id, 2)).error?.message).toBe("content_gone"); // son propre produit
    expect((await cart(issa, id, 1)).error).toBeNull();
    expect((await order(issa, [id], 5000)).error?.message).toBe("below_minimum");
    await cart(issa, id, 21);
    expect((await order(issa, [id], 84000)).error?.message).toBe("out_of_stock");
    await cart(issa, id, 10);
    expect((await order(issa, [id], 50000)).error?.message).toBe("price_changed");
    expect((await awa.db.from("cart_items").select("listing_id").eq("user_id", issa.id)).data).toEqual([]);
    const { data: placed, error } = await order(issa, [id], 40000);
    expect(error).toBeNull();
    expect((await order(issa, [id], 40000)).error?.message).toBe("content_gone"); // double appui
    expect(await types(awa)).toEqual(["order_new"]);
    expect((await fanta.db.from("orders").select("id")).data).toEqual([]);
    expect((await fanta.db.from("order_items").select("order_id").eq("order_id", placed)).data).toEqual([]);
    expect((await issa.db.from("orders").update({ total: 1 }).eq("id", placed)).error).not.toBeNull();

    expect((await issa.db.rpc("save_review", { p_seller: awa.id, p_rating: 5, p_received: true, p_body: "" })).error).not.toBeNull();
    for (const [m, status] of [[issa, "accepted"], [awa, "delivered"], [awa, "shipped"], [fanta, "cancelled"]] as const) expect((await update(m, placed, status)).error?.message).toBe("order_changed");
    expect((await update(awa, placed, "accepted")).error).toBeNull();
    expect(await stock(id)).toBe(10);
    expect((await update(awa, placed, "cancelled")).error).toBeNull();
    expect(await stock(id)).toBe(20);

    await cart(issa, id, 2);
    const { data: second } = await order(issa, [id], 10000);
    await update(awa, second, "accepted");
    await update(awa, second, "shipped");
    expect((await update(issa, second, "delivered")).error).toBeNull();
    expect(await types(issa)).toEqual(["order_update"]);
    expect(await types(awa)).toEqual(["order_new", "order_received"]);
    expect((await issa.db.rpc("save_review", { p_seller: awa.id, p_rating: 5, p_received: true, p_body: "Merci" })).error).toBeNull();
    // Les coordonnées s'effacent après 90 jours ; la commande reste.
    await admin.from("orders").update({ closed_at: new Date(Date.now() - 91 * DAY).toISOString() }).eq("id", second);
    await admin.rpc("shop_maintenance");
    const mine = (await issa.db.rpc("my_orders", { p_selling: false })).data as { id: string; address: string; total: number }[];
    expect(mine.map((o) => [o.id, o.address])).toEqual([[second, ""], [placed, "Secteur 4, Bobo"]]);
  });

  it("revend le produit d'un fournisseur et lui transmet la commande", async () => {
    const { data: supplier } = await openShop(awa, "Grossiste");
    const { data: reseller } = await openShop(issa, "Revendeur");
    const closed = await product(awa, supplier);
    const source = await product(awa, supplier, { resale: true, stock: 5 });
    const resell = (m: Member, p_source: string, p_price = 8000) => m.db.rpc("resell_listing", { p_source, p_price });
    expect((await resell(issa, closed)).error?.message).toBe("content_gone");
    expect((await resell(fanta, source)).error?.message).toBe("shop_expired");
    expect((await resell(awa, source)).error?.message).toBe("content_gone");
    const { data: copy, error } = await resell(issa, source);
    expect(error).toBeNull();
    expect((await resell(issa, source)).error?.message).toBe("already_resold");
    expect((await fanta.db.from("listings").select("page_id,price,media:listing_media(path)").eq("id", copy).single()).data).toMatchObject({ page_id: reseller, price: 8000, media: [{}] });

    await cart(fanta, copy, 6);
    expect((await order(fanta, [copy], 48000)).error?.message).toBe("out_of_stock"); // stock du fournisseur
    await cart(fanta, copy, 2);
    const { data: sold } = await order(fanta, [copy], 16000);
    expect((await issa.db.rpc("forward_order", { p_id: sold })).error?.message).toBe("content_gone"); // pas encore acceptée
    await update(issa, sold, "accepted");
    expect((await fanta.db.rpc("forward_order", { p_id: sold })).error?.message).toBe("content_gone");
    expect((await issa.db.rpc("forward_order", { p_id: sold })).data).toBe(1);
    expect((await issa.db.rpc("forward_order", { p_id: sold })).error?.message).toBe("already_forwarded");
    const sales = async (m: Member) => (await m.db.rpc("my_orders", { p_selling: true })).data[0];
    expect(await sales(awa)).toMatchObject({ total: 10000, address: "Secteur 4, Bobo", person: { id: issa.id } });
    expect(await sales(issa)).toMatchObject({ total: 16000, forwarded: true, items: [{ supplier_price: 5000 }] });

    // Le fournisseur retire son accord : la copie disparaît, l'original reste.
    expect((await awa.db.rpc("save_listing", { p_id: source, p_listing: { ...FIELDS, stock: 5, resale: false } })).error).toBeNull();
    expect([await sees(fanta, copy), await sees(fanta, source)]).toEqual([false, true]);
  });

  it("disparaît et revient avec la boutique retirée par la modération", async () => {
    const { data: shop } = await openShop(awa);
    const [kept, before] = [await product(awa, shop), await product(awa, shop)];
    await admin.from("listings").update({ removed_at: "2026-01-01T00:00:00Z" }).eq("id", before);
    await issa.db.from("reports").insert({ page_id: shop, reason: "scam" });
    const act = (p_action: string) => chef.db.rpc("moderate", { p_kind: "page", p_id: shop, p_action, p_reason: "scam" });
    expect((await act("remove")).error).toBeNull();
    expect(await sees(issa, kept)).toBe(false);
    expect((await act("restore")).error).toBeNull();
    expect([await sees(issa, kept), await sees(issa, before)]).toEqual([true, false]);
  });
});

describe("favoris et vitrine publique", () => {
  it("garde les favoris privés et n'accepte que des articles visibles", async () => {
    const { data: shop } = await openShop(awa);
    const id = await product(awa, shop);
    const save = (m: Member, listing_id = id) => m.db.from("listing_saves").insert({ user_id: m.id, listing_id });
    expect((await save(issa)).error).toBeNull();
    expect((await save(issa)).error?.code).toBe("23505");
    expect((await issa.db.from("listing_saves").insert({ user_id: fanta.id, listing_id: id })).error).not.toBeNull();
    for (const m of [awa, fanta]) expect((await m.db.from("listing_saves").select("listing_id")).data).toEqual([]);
    expect((await visitor().from("listing_saves").select("listing_id")).error).not.toBeNull();
    await setEnd(awa, -1);
    // Boutique fermée : le favori reste, mais l'article n'est plus lisible ; personne d'autre ne peut l'ajouter.
    expect((await issa.db.from("listing_saves").select("listing_id,listing:listings(id)")).data).toEqual([{ listing_id: id, listing: null }]);
    expect((await save(fanta)).error).not.toBeNull();
    expect((await issa.db.from("listing_saves").delete().eq("listing_id", id).select("listing_id")).data).toHaveLength(1);
  });

  it("ne montre à un visiteur que la boutique ouverte dont le vendeur l'a choisi", async () => {
    const { data: shop } = await openShop(awa, "Vitrine");
    const id = await product(awa, shop, { stock: 3 });
    const small = await product(awa, null);
    const path = (await admin.from("listing_media").select("path").eq("listing_id", id).single()).data!.path as string;
    const smallPath = (await admin.from("listing_media").select("path").eq("listing_id", small).single()).data!.path as string;
    const web = visitor();
    const seen = async () => {
      const index = (await web.rpc("web_index")).data as { shops: string[]; products: string[] };
      const inList = ((await web.rpc("web_shops")).data as { id: string }[]).some((s) => s.id === shop);
      const results = [index.shops.includes(shop), index.products.includes(id), inList, (await web.rpc("web_shop", { p_id: shop })).data !== null,
        (await web.rpc("web_product", { p_id: id })).data !== null, (await web.storage.from("post-media").download(path)).error === null];
      expect(new Set(results).size).toBe(1);
      return results[0];
    };
    const setWeb = (m: Member, on_web: boolean) => m.db.from("pages").update({ on_web }).eq("id", shop).select("id");
    expect(await seen()).toBe(false);
    expect((await setWeb(issa, true)).data).toEqual([]);
    expect((await setWeb(awa, true)).data).toHaveLength(1);
    expect(await seen()).toBe(true);

    // Ni le nom du membre, ni son compte ; la petite annonce et les tables restent fermées.
    const all = JSON.stringify([(await web.rpc("web_shop", { p_id: shop })).data, (await web.rpc("web_product", { p_id: id })).data]);
    expect(all).not.toContain(awa.username);
    expect(all).not.toMatch(/owner|seller/);
    expect((await web.rpc("web_product", { p_id: small })).data).toBeNull();
    expect((await web.storage.from("post-media").download(smallPath)).error).not.toBeNull();
    for (const table of ["pages", "listings", "listing_media", "profiles"]) expect((await web.from(table).select("*").limit(1)).error).not.toBeNull();

    await admin.from("listings").update({ removed_at: new Date().toISOString() }).eq("id", id);
    expect([(await web.rpc("web_product", { p_id: id })).data, (await web.storage.from("post-media").download(path)).data]).toEqual([null, null]);
    await admin.from("listings").update({ removed_at: null }).eq("id", id);
    await setEnd(awa, -1);
    expect(await seen()).toBe(false);
    await setEnd(awa, 5);
    expect(await seen()).toBe(true);
    await setWeb(awa, false);
    expect(await seen()).toBe(false);
  });

  it("enregistre le choix dès l'ouverture", async () => {
    const { data: shop } = await issa.db.rpc("open_shop", { p_page: null, p_shop: { name: "Ouverte", country: "BF", city: "Bobo", on_web: true } });
    expect((await visitor().rpc("web_shop", { p_id: shop })).data).toMatchObject({ name: "Ouverte", products: [] });
  });
});
