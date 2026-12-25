import { expect, test, type Page } from "@playwright/test";
import { admin, createMember, PASSWORD, type Member } from "../helpers";

async function signIn(page: Page, member: Member, to: string) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(member.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/connexion");
  await page.goto(to);
}

test("vitrine et favoris : publier sur Internet, lire sans compte, garder un produit", async ({ page, browser, request }) => {
  test.setTimeout(60_000);
  // Un administrateur ouvre une boutique sans dépendre des prix réglés par les autres tests.
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  await admin.from("user_roles").insert({ user_id: awa.id, role: "admin" });
  const name = `Vitrine ${awa.username.slice(-8)}`;
  const title = `Panier </script> ${awa.username.slice(-8)}`;
  await signIn(page, awa, "/marche/boutique");
  await page.getByLabel("Nom de la boutique").fill(name);
  await page.getByLabel("Ville").fill("Koudougou");
  await expect(page.getByLabel(/^Visible sur Google/)).not.toBeChecked();
  await page.getByRole("button", { name: "Ouvrir ma boutique" }).click();
  await expect(page.getByText("Seuls les membres de VELORA voient votre boutique.")).toBeVisible();
  await page.getByRole("link", { name: "Ajouter un produit" }).click();
  await page.getByLabel("Photos de l'article").setInputFiles("public/icons/velora-512.png");
  await page.getByLabel("Titre").fill(title);
  await page.getByLabel("Prix", { exact: true }).fill("5 000");
  await page.getByLabel("Catégorie").selectOption("fashion");
  await page.getByRole("button", { name: "Mettre en vente" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const id = page.url().split("/").pop()!;
  expect((await request.get(`/produit/${id}`)).status()).toBe(404);

  await page.goto("/marche/boutique");
  await page.getByLabel(/^Visible sur Google/).check();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  const link = await page.getByLabel("Lien public de ma boutique").inputValue();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto("/boutiques");
  await visitor.getByRole("link", { name: new RegExp(name) }).click();
  await visitor.waitForURL((url) => url.pathname === new URL(link).pathname);
  await visitor.getByRole("link", { name: title }).click();
  await expect(visitor.getByRole("heading", { name: title })).toBeVisible();
  const photo = visitor.getByRole("img", { name: /photo 1/ });
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const response = await request.get(`/produit/${id}`);
  expect(response.headers().link).toContain(`<https://veloraafrica.vercel.app/produit/${id}>; rel="canonical"`);
  const html = await response.text();
  expect(html).not.toContain(awa.username);
  const data = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)![1]!) as { name: string; offers: { price: number } };
  expect([data.name, data.offers.price]).toEqual([title, 5000]);
  expect(await (await request.get("/sitemap.xml")).text()).toContain(`/produit/${id}`);
  await visitor.getByRole("link", { name: "Commander ou écrire au vendeur" }).click();
  await visitor.waitForURL("**/connexion?suite=*");

  await signIn(visitor, issa, `/marche/${id}`);
  await visitor.getByRole("button", { name: "Ajouter aux favoris" }).click();
  await expect(visitor.getByRole("button", { name: "Dans vos favoris" })).toBeVisible();
  await visitor.goto("/marche");
  await visitor.getByRole("link", { name: "Favoris" }).click();
  await visitor.getByRole("link", { name: title }).click();
  await visitor.getByRole("button", { name: "Dans vos favoris" }).click();
  await expect(visitor.getByRole("button", { name: "Ajouter aux favoris" })).toBeVisible();
  await expect.poll(async () => (await issa.db.from("listing_saves").select("listing_id")).data).toEqual([]);
  await visitor.goto("/marche/favoris");
  await expect(visitor.getByText("Aucun favori")).toBeVisible();
});
