import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { createMember, createPost, PASSWORD, type Member } from "../helpers";

const png = readFileSync("public/icons/velora-192.png");

async function signIn(page: Page, member: Member, to: string) {
  await page.goto(`/connexion?suite=${encodeURIComponent(to)}`);
  await page.getByLabel("Adresse e-mail").fill(member.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/connexion");
  await page.goto(to);
}

test("commentaire vocal : annuler, envoyer, écouter, supprimer", async ({ page, browser }) => {
  test.setTimeout(45_000);
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  const post = await createPost(awa, "Dites-le à voix haute");
  await page.context().grantPermissions(["microphone"]);
  await signIn(page, issa, `/publication/${post}`);
  const micro = page.getByRole("button", { name: "Enregistrer un commentaire vocal" });
  await micro.click();
  await expect(page.getByText("0:01 / 1:00")).toBeVisible();
  await page.getByRole("button", { name: "Annuler l'enregistrement" }).click();
  await micro.click();
  await expect(page.getByText("0:02 / 1:00")).toBeVisible();
  await page.getByRole("button", { name: "Envoyer le commentaire vocal" }).click();
  await expect(micro).toBeVisible();
  const listen = (p: Page) => p.getByRole("button", { name: /^Écouter le message vocal/ });
  await expect(listen(page)).toHaveCount(1);

  const other = await browser.newContext();
  const phone = await other.newPage();
  await signIn(phone, awa, "/notifications");
  await phone.getByText("Commentaire vocal").click();
  await listen(phone).click();
  await expect.poll(() => phone.locator("audio").evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0.5);
  await other.close();

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Options" }).last().click();
  await page.getByRole("button", { name: "Supprimer" }).click();
  await expect(listen(page)).toHaveCount(0);
});

test("stories : texte, photo, lecture, qui a vu, suppression", async ({ page, browser }) => {
  test.setTimeout(45_000);
  const [awa, issa] = await Promise.all([createMember("conteuse"), createMember("lecteur")]);
  await issa.db.from("follows").insert({ follower_id: issa.id, following_id: awa.id });
  await signIn(page, awa, "/fil");
  await page.getByRole("link", { name: "Créer une story" }).click();
  await page.getByLabel("Votre story").fill("Bonne fête à tous");
  await page.getByRole("button", { name: "Rubis" }).click();
  await page.getByRole("button", { name: "Publier la story" }).click();
  await expect(page).toHaveURL(new RegExp(`/stories/${awa.username}`));
  await expect(page.getByText("Bonne fête à tous")).toBeVisible();

  await page.goto("/story/nouvelle");
  await page.getByLabel("Choisir une photo").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: png });
  await page.getByLabel("Texte sur la photo").fill("Avec une photo");
  await page.getByRole("button", { name: "Publier la story" }).click();
  await expect(page).toHaveURL(new RegExp(`/stories/${awa.username}`));

  const other = await browser.newContext();
  const phone = await other.newPage();
  await signIn(phone, issa, "/fil");
  await phone.getByRole("link", { name: "Story de conteuse Test, nouvelle" }).first().click();
  await expect(phone.getByRole("region", { name: "Story de conteuse Test" }).getByText("Bonne fête à tous")).toBeVisible();
  // Avance toute seule vers la photo, puis en pause.
  await expect(phone.getByAltText("Avec une photo")).toBeVisible({ timeout: 10_000 });
  await phone.getByRole("button", { name: "Mettre en pause" }).click();
  expect(await phone.getByAltText("Avec une photo").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(phone.getByRole("link", { name: "Écrire à conteuse Test" })).toBeVisible();
  await expect(phone.getByRole("button", { name: "Supprimer la story" })).toHaveCount(0);

  page.on("dialog", (d) => d.accept());
  await page.goto(`/stories/${awa.username}`);
  await page.getByRole("button", { name: "Qui a vu ?" }).click();
  await expect(page.getByRole("link", { name: "lecteur Test" })).toBeVisible();
  await page.getByRole("button", { name: "Supprimer la story" }).click();
  await expect(page).toHaveURL(/\/fil/);
  await phone.goto(`/stories/${awa.username}`);
  await expect(phone.getByText("Story 1 sur 1").or(phone.getByRole("img", { name: "Story 1 sur 1" }))).toBeVisible();
  await expect(phone.getByText("Bonne fête à tous")).toHaveCount(0);
  await other.close();
});
