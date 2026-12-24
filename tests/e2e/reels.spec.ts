import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { admin, createMember, PASSWORD, type Member } from "../helpers";

// 1080 × 1920, H.264 et AAC comme un téléphone, avec une position GPS cachée.
const VIDEO = "tests/fixtures/video.mp4";

async function signIn(page: Page, member: Member, to: string) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(member.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/connexion");
  await page.goto(to);
}

test("réel : préparer, publier, regarder, commenter, lire dans le fil", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const [awa, issa] = await Promise.all([createMember("cineaste"), createMember("public")]);
  await signIn(page, awa, "/publier");
  await page.getByRole("link", { name: "Vidéo" }).click();
  const input = page.getByLabel("Choisir une vidéo");
  await input.setInputFiles({ name: "faux.mp4", mimeType: "video/mp4", buffer: Buffer.from("pas une vidéo") });
  await expect(page.getByText("Ce fichier n'est pas une vidéo que VELORA peut lire.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Publier le réel" })).toBeDisabled();
  await input.setInputFiles(VIDEO);
  await expect(page.getByText("Durée 0:03", { exact: false })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Description").fill("Mon premier réel");
  await page.getByRole("button", { name: "Publier le réel" }).click();
  await expect(page).toHaveURL(/\/reels\?debut=/, { timeout: 15_000 });
  const id = new URL(page.url()).searchParams.get("debut")!;

  // Plus petite, et sans la position cachée.
  const { data: media } = await admin.from("post_media").select("width,height,video_path").eq("post_id", id).single();
  expect([media!.width, media!.height]).toEqual([540, 960]);
  const { data: file } = await admin.storage.from("post-videos").download(media!.video_path);
  expect(readFileSync(VIDEO).includes("12.3714")).toBe(true);
  expect(Buffer.from(await file!.arrayBuffer()).includes("12.3714")).toBe(false);

  const other = await browser.newContext();
  const phone = await other.newPage();
  await signIn(phone, issa, `/reels?debut=${id}`);
  const reel = phone.getByRole("article", { name: "Réel de cineaste Test" }).first();
  const time = (p: Page) => () => p.locator("video").first().evaluate((v: HTMLVideoElement) => v.currentTime);
  await expect.poll(time(phone)).toBeGreaterThan(0.3);
  await reel.getByRole("button", { name: "Mettre en pause" }).click();
  await expect(reel.getByRole("button", { name: "Lire la vidéo" })).toBeVisible();
  await reel.getByRole("button", { name: "J'aime", exact: true }).click();
  await expect(reel.getByTestId("reactions-count")).toHaveText("1");
  await reel.getByRole("button", { name: "Commenter" }).click();
  await reel.getByLabel("Votre commentaire").fill("Bravo !");
  await reel.getByRole("button", { name: "Envoyer", exact: true }).click();
  await reel.getByRole("link", { name: "Commentaires : 1" }).click();
  await expect(phone.getByRole("listitem").getByText("Bravo !")).toBeVisible();
  // Sur la publication, rien ne se charge avant l'appui.
  await expect(phone.locator("video")).toHaveCount(0);
  await phone.getByRole("button", { name: /^Lire la vidéo de cineaste Test/ }).click();
  await expect.poll(time(phone)).toBeGreaterThan(0.3);
  await phone.goto("/fil");
  await expect(phone.getByRole("link", { name: "Réel de cineaste Test" }).first()).toBeVisible();
  await other.close();
});
