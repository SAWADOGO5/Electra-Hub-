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

test("boutique : ouvrir, ajouter un produit, commander, livrer, s'abonner", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const [chef, awa, issa] = await Promise.all([createMember("chef"), createMember("awa"), createMember("issa")]);
  await admin.from("user_roles").insert({ user_id: chef.id, role: "admin" });
  // Réglages communs à toute la base : parcours.spec.ts garde les mêmes prix de boutique.
  const { data: settings } = await chef.db.rpc("admin_payment_settings");
  await chef.db.rpc("save_payment_settings", {
    p_enabled: settings.enabled, p_holder: settings.holder || "Titulaire Test", p_orange: settings.orange ?? "70000000", p_moov: settings.moov ?? "",
    p_prices: settings.prices, p_badge: settings.badge_price, p_shop_month: 2500, p_shop_year: 25000,
  });
  const name = `Tissages ${awa.username.slice(-8)}`;
  const title = `Pagne ${awa.username.slice(-8)}`;
  await signIn(page, awa, "/marche");
  await page.getByRole("link", { name: "Ma boutique" }).click();
  await expect(page.getByText("Le premier mois est gratuit.")).toBeVisible();
  await expect(page.getByText(/2\s500\sFCFA par mois, ou 25\s000\sFCFA par an/)).toBeVisible();
  await page.getByLabel("Nom de la boutique").fill(name);
  await page.getByLabel("Ville").fill("Koudougou");
  await page.getByRole("button", { name: "Ouvrir ma boutique" }).click();
  await expect(page.getByText(/Ouverte jusqu'au .*mois gratuit/)).toBeVisible();

  await page.getByRole("link", { name: "Ajouter un produit" }).click();
  await page.getByLabel("Photos de l'article").setInputFiles("public/icons/velora-512.png");
  await page.getByLabel("Titre").fill(title);
  await page.getByLabel("Prix", { exact: true }).fill("5 000");
  await page.getByLabel("Catégorie").selectOption("fashion");
  await expect(page.getByLabel("Ville")).toHaveValue("Koudougou");
  await page.getByLabel("Stock").fill("20");
  await page.getByLabel("Lot 1 : à partir").fill("10");
  await page.getByLabel("Lot 1 : prix").fill("6000");
  await page.getByRole("button", { name: "Mettre en vente" }).click();
  await expect(page.getByText(/Lot 1 : la quantité/)).toBeVisible();
  await page.getByLabel("Lot 1 : prix").fill("4000");
  await page.getByRole("button", { name: "Mettre en vente" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  other.on("dialog", (dialog) => dialog.accept());
  await signIn(other, issa, "/marche?vue=boutiques");
  await other.getByLabel("Boutique ou ville").fill(name);
  await other.getByRole("button", { name: "Rechercher" }).click();
  await other.getByRole("link", { name: new RegExp(name) }).click();
  await other.getByRole("link", { name: title }).click();
  await other.getByLabel("Quantité").fill("10");
  await expect(other.getByText(/Total : 40\s000\sFCFA/)).toBeVisible();
  await other.getByRole("button", { name: "Ajouter au panier" }).click();
  await other.getByRole("link", { name: "Voir mon panier" }).click();
  await other.getByRole("button", { name: /^Commander/ }).click();
  await other.getByLabel("Numéro de téléphone").fill("70 11 22 33");
  await other.getByLabel("Adresse de livraison").fill("Secteur 4, près de l'école");
  await other.getByRole("button", { name: /Envoyer la commande/ }).click();
  await other.waitForURL("**/marche/commandes");
  await expect(other.getByText("En attente du vendeur")).toBeVisible();

  await page.goto("/notifications");
  await page.getByRole("link", { name: /a passé une commande/ }).click();
  await expect(page.getByText("Secteur 4, près de l'école")).toBeVisible();
  await page.getByLabel("Message au client").fill("Livraison demain");
  await page.getByRole("button", { name: "Accepter" }).click();
  await page.getByRole("button", { name: "Marquer comme expédiée" }).click();
  await expect(page.getByText("Expédiée")).toBeVisible();
  await other.reload();
  await expect(other.getByText("Livraison demain")).toBeVisible();
  await other.getByRole("button", { name: "J'ai reçu ma commande" }).click();
  await expect(other.getByText("Reçue", { exact: true })).toBeVisible();
  await expect(other.getByRole("link", { name: "Donner un avis sur le vendeur" })).toBeVisible();

  await page.goto("/marche/boutique");
  await page.getByRole("button", { name: /1 an/ }).click();
  await expect(page.getByRole("heading", { name: /À payer : 25\s000\sFCFA/ })).toBeVisible();
  // Version Play Store : la boutique se gère, mais aucun prix d'abonnement n'est montré.
  await page.goto("/?app=play");
  await page.goto("/marche/boutique");
  await expect(page.getByText("Ouverte.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Abonnement" })).toHaveCount(0);
});
