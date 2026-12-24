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
