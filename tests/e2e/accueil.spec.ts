import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createMember, createPost, PASSWORD } from "../helpers";

test("accueil : barres, cartes de story, texte coupé et publication masquée", async ({ page }) => {
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  const id = randomUUID().slice(0, 8);
  await createPost(issa, `Longue histoire ${id} ${"mot ".repeat(150)}fin du texte`);
  expect((await issa.db.rpc("create_story", { p_body: `Bonjour ${id}`, p_visibility: "public", p_color: "ruby" })).error).toBeNull();
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(awa.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/fil/);

  const stories = page.getByRole("region", { name: "Stories" });
  await expect(stories.getByRole("link", { name: "Créer un réel" })).toHaveAttribute("href", "/reels/nouveau");
  await expect(stories.getByText(`Bonjour ${id}`)).toBeVisible();
  for (const name of ["Menu", "Publier", "Recherche", "Messages", "Accueil", "Marché", "Réels", "Publicités", "Notifications", "Mon profil"]) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveCount(1);
  }

  const post = page.getByRole("article").filter({ hasText: `Longue histoire ${id}` });
  await expect(post.getByText("fin du texte")).toHaveCount(0);
  await post.getByRole("button", { name: "Lire la suite" }).click();
  await expect(post.getByText("fin du texte")).toBeVisible();

  const hide = post.getByRole("button", { name: "Masquer cette publication" });
  await hide.click();
  await expect(post).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler" }).click();
  await hide.click();
  await expect(page.getByText("Publication masquée sur cet appareil.")).toBeVisible();
  await page.reload();
  await expect(stories).toBeVisible();
  await expect(page.getByText(`Longue histoire ${id}`)).toHaveCount(0);
  await expect(page.getByText("Publication masquée sur cet appareil.")).toHaveCount(0);
});

test("sous une publication : commenter, message anonyme, statistiques", async ({ browser }) => {
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  const id = randomUUID().slice(0, 8);
  await createPost(issa, `Donnez votre avis ${id}`);
  const open = async (email: string) => {
    const page = await (await browser.newContext({ ...test.info().project.use })).newPage();
    await page.goto("/connexion");
    await page.getByLabel("Adresse e-mail").fill(email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/\/fil/);
    return { page, post: page.getByRole("article").filter({ hasText: `Donnez votre avis ${id}` }) };
  };
  const reader = await open(awa.email);
  await expect(reader.post.getByRole("button", { name: "Statistiques" })).toHaveCount(0);
  await reader.post.getByRole("button", { name: "Commenter" }).click();
  await reader.post.getByLabel("Votre commentaire").fill("Très beau");
  await reader.post.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(reader.post.getByRole("link", { name: "Commentaires : 1" })).toBeVisible();
  await reader.post.getByRole("button", { name: "Message anonyme" }).click();
  await reader.post.getByLabel("Message anonyme à l'auteur").fill(`Secret ${id}`);
  await reader.post.getByRole("button", { name: "Envoyer sans mon nom" }).click();
  await expect(reader.post.getByText("Envoyé sans votre nom.")).toBeVisible();
  await expect.poll(async () => (await issa.db.rpc("post_stats", { p_id: (await issa.db.from("posts").select("id").eq("author_id", issa.id).single()).data!.id })).data.views, { timeout: 10_000 }).toBe(1);

  const author = await open(issa.email);
  await author.post.getByRole("button", { name: "Statistiques" }).click();
  const stats = author.post.getByRole("region", { name: "Statistiques" });
  await expect(stats).toContainText("Personnes qui l'ont vue1");
  await expect(stats).toContainText("Commentaires1");
  await author.page.goto("/notifications");
  await author.page.getByRole("link", { name: /Vous avez reçu un message anonyme/ }).click();
  await expect(author.page).toHaveURL(/\/anonymes/);
  const secret = author.page.getByRole("listitem").filter({ hasText: `Secret ${id}` });
  await expect(secret).toBeVisible();
  await expect(author.page.getByRole("main")).not.toContainText("awa Test");
  await secret.getByRole("button", { name: "Bloquer cette personne" }).click();
  await expect(secret.getByText("ne pourra plus vous envoyer")).toBeVisible();
  await secret.getByRole("button", { name: "Supprimer" }).click();
  await expect(author.page.getByText("Aucun message anonyme")).toBeVisible();
});
