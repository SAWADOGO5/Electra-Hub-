import { expect, test, type Page } from "@playwright/test";
import { createMember, PASSWORD, type Member } from "../helpers";

async function signIn(page: Page, member: Pick<Member, "email">, next: string) {
  await page.goto(`/connexion?suite=${encodeURIComponent(next)}`);
  await page.getByLabel("Adresse e-mail").fill(member.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname === next);
}

test("Marché : vendre, contacter, donner un avis, répondre, vendu", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  const title = `Panier tressé ${awa.username.slice(-8)}`;
  await signIn(page, awa, "/marche");
  await page.getByRole("link", { name: "Vendre", exact: true }).click();
  await page.getByLabel("Titre").fill(title);
  await page.getByLabel("Prix").fill("12 500");
  await page.getByLabel("Catégorie").selectOption("home");
  await page.getByLabel("Ville").fill("Ouagadougou");
  await page.getByRole("button", { name: "Mettre en vente" }).click();
  await expect(page.getByText("Ajoutez au moins une photo de l'article.")).toBeVisible();
  await page.getByLabel("Photos de l'article").setInputFiles("public/icons/velora-512.png");
  await page.getByRole("button", { name: "Mettre en vente" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("12 500 FCFA")).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await signIn(other, issa, "/marche");
  await other.getByLabel("Article ou ville").fill(title);
  await other.getByRole("button", { name: "Rechercher" }).click();
  await other.getByRole("link", { name: title }).click();
  await expect(other.getByText("Pas encore d'avis")).toBeVisible();
  await expect(other.getByText("Pour éviter les arnaques")).toBeVisible();
  await expect.poll(() => other.getByRole("img", { name: /photo 1/ }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await other.getByRole("button", { name: "Contacter le vendeur" }).click();
  await other.waitForURL(`**/messages/${awa.username}`);
  await expect(other.getByText(new RegExp(`À propos de votre annonce « ${title} »`))).toBeVisible();
  await other.goto("/marche/avis");
  await expect(other.getByText("quand le vendeur aura répondu")).toBeVisible();

  expect((await awa.db.rpc("send_message", { p_to: issa.id, p_body: "Oui" })).error).toBeNull();
  await other.reload();
  await other.getByRole("button", { name: "Donner mon avis" }).click();
  await other.getByLabel("4 sur 5 : Bien").check();
  await other.getByLabel("Votre commentaire").fill("Beau travail, à l'heure.");
  await other.getByRole("button", { name: "Publier mon avis" }).click();
  await expect(other.getByRole("button", { name: "Modifier mon avis" })).toBeVisible();

  await page.goto("/notifications");
  await page.getByRole("link", { name: /a donné son avis/ }).click();
  await expect(page.getByText("Beau travail, à l'heure.")).toBeVisible();
  await expect(page.getByText("4 sur 5 · 1 avis")).toBeVisible();
  await page.getByRole("button", { name: "Répondre" }).click();
  await page.getByLabel("Votre réponse publique").fill("Merci beaucoup !");
  await page.getByRole("button", { name: "Publier ma réponse" }).click();
  await expect(page.getByText("Réponse du vendeur")).toBeVisible();

  await other.goto(`/u/${awa.username}`);
  await other.getByRole("link", { name: /Marché : 1 annonce/ }).click();
  await expect(other.getByText("Merci beaucoup !")).toBeVisible();

  await page.getByRole("link", { name: title }).click();
  await page.getByRole("link", { name: "Modifier" }).click();
  await page.getByLabel("Prix").fill("10000");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("10 000 FCFA")).toBeVisible();
  await page.getByRole("button", { name: "Marquer comme vendu" }).click();
  await expect(page.getByRole("button", { name: "Remettre en vente" })).toBeVisible();
  await other.reload();
  await expect(other.getByRole("link", { name: title })).toHaveCount(0);

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Supprimer" }).click();
  await page.waitForURL("**/marche/mes-annonces");
  await expect(page.getByText("Aucune annonce", { exact: true })).toBeVisible();
});
