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

test("devis : demander, répondre, accepter", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  // La boutique de l'équipe est ouverte sans abonnement.
  await admin.from("user_roles").insert({ user_id: issa.id, role: "admin" });
  const title = `Chaises ${awa.username.slice(-8)}`;
  await signIn(page, awa, `/marche?q=${title}`);
  await page.getByRole("link", { name: "Demander un devis aux boutiques" }).click();
  await expect(page.getByLabel("Que cherchez-vous ?")).toHaveValue(title);
  await page.getByLabel("Quantité").fill("10");
  await page.getByLabel("Catégorie").selectOption("home");
  await page.getByLabel("Budget pour le tout").fill("12.50");
  await page.getByLabel("Ville de livraison").fill("Ouagadougou");
  await page.getByRole("button", { name: "Publier ma demande" }).click();
  await expect(page.getByText("Écrivez un montant en chiffres")).toBeVisible();
  await page.getByLabel("Budget pour le tout").fill("60 000");
  await page.getByRole("button", { name: "Publier ma demande" }).click();
  await expect(page.getByText(/Ouverte jusqu'au/)).toBeVisible();
  await expect(page.getByText("En attente des boutiques")).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await signIn(other, issa, "/marche/devis");
  await other.getByRole("link", { name: new RegExp(title) }).click();
  await other.getByRole("link", { name: "Ma boutique" }).click();
  await other.getByLabel("Nom de la boutique").fill(`Meubles ${issa.username.slice(-8)}`);
  await other.getByLabel("Ville").fill("Ouagadougou");
  await other.getByRole("button", { name: "Ouvrir ma boutique" }).click();
  await expect(other.getByRole("link", { name: "Ajouter un produit" })).toBeVisible();
  await other.goto("/marche/devis");
  await other.getByRole("link", { name: new RegExp(title) }).click();
  await other.getByLabel("Mon prix par pièce").fill("5 000");
  await expect(other.getByText(/Total pour 10 : 50\s000\sFCFA/)).toBeVisible();
  await other.getByLabel("Message à l'acheteur").fill("Livraison comprise");
  await other.getByRole("button", { name: "Envoyer mon devis" }).click();
  await expect(other.getByText("Devis envoyé.")).toBeVisible();

  await page.goto("/notifications");
  await page.getByRole("link", { name: /a répondu à votre demande de devis/ }).click();
  await page.getByRole("link", { name: /1 devis reçu/ }).click();
  await expect(page.getByText("Livraison comprise")).toBeVisible();
  await page.getByRole("button", { name: /Accepter ce devis : 50\s000/ }).click();
  await page.getByLabel("Numéro de téléphone").fill("70 11 22 33");
  await page.getByLabel("Adresse de livraison").fill("Secteur 4, près de l'école");
  await page.getByRole("button", { name: /Envoyer la commande/ }).click();
  await page.waitForURL("**/marche/commandes");
  await expect(page.getByText(title)).toBeVisible();
  await other.goto("/marche/commandes?vue=ventes");
  await expect(other.getByText("Secteur 4, près de l'école")).toBeVisible();
  await other.getByRole("button", { name: "Accepter" }).click();
  await expect(other.getByRole("button", { name: "Marquer comme expédiée" })).toBeVisible();
});
