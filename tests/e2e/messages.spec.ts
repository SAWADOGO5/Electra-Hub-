import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { admin, createMember, createPost, PASSWORD, visitor, type Member } from "../helpers";

async function signIn(page: Page, member: Pick<Member, "email">, next = "/fil") {
  await page.goto(`/connexion?suite=${encodeURIComponent(next)}`);
  await page.getByLabel("Adresse e-mail").fill(member.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname === next);
}

test("messages : demande, acceptation, réception sans recharger, photo, suppression", async ({ page, browser }) => {
  test.setTimeout(45_000);
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  await signIn(page, awa, `/u/${issa.username}`);
  await page.getByRole("link", { name: "Message", exact: true }).click();
  await page.getByLabel("Votre message").fill("Bonjour Issa");
  await expect(page.getByRole("button", { name: "Choisir une photo" })).toHaveCount(0);
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.getByText("Demande envoyée.")).toBeVisible();

  const other = await browser.newContext();
  const phone = await other.newPage();
  await signIn(phone, issa);
  await phone.getByRole("link", { name: /^Messages/ }).first().click();
  await expect(phone.getByRole("heading", { name: "Demandes de message" })).toBeVisible();
  await phone.getByText("Bonjour Issa").click();
  await phone.getByRole("button", { name: "Accepter" }).click();
  await phone.getByLabel("Votre message").fill("Bienvenue Awa");
  await phone.getByRole("button", { name: "Envoyer le message" }).click();

  // Sans recharger la page.
  await expect(page.getByText("Bienvenue Awa")).toBeVisible({ timeout: 12_000 });
  await page.getByLabel("Ajouter une photo").setInputFiles("public/icons/velora-192.png");
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  const photo = phone.getByAltText("Photo", { exact: true });
  await expect(photo).toBeVisible({ timeout: 12_000 });
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText("· Lu")).toBeVisible({ timeout: 12_000 });

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("listitem").filter({ hasText: "Bonjour Issa" }).getByRole("button", { name: "Options" }).click();
  await page.getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByText("Message supprimé")).toBeVisible();
  await expect(phone.getByText("Message supprimé")).toBeVisible({ timeout: 12_000 });
  await expect(phone.getByText("Bonjour Issa")).toHaveCount(0);
  await other.close();
});

test("message vocal : annuler, envoyer, écouter, micro refusé", async ({ page, browser }) => {
  test.setTimeout(45_000);
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  await issa.db.from("follows").insert({ follower_id: issa.id, following_id: awa.id });
  await page.context().grantPermissions(["microphone"]);
  await signIn(page, awa, `/messages/${issa.username}`);
  const micro = page.getByRole("button", { name: "Enregistrer un message vocal" });
  await micro.click();
  await expect(page.getByText("0:01 / 3:00")).toBeVisible();
  await page.getByRole("button", { name: "Annuler l'enregistrement" }).click();
  await expect(micro).toBeVisible();
  await micro.click();
  await expect(page.getByText("0:02 / 3:00")).toBeVisible();
  await page.getByRole("button", { name: "Envoyer le message vocal" }).click();
  await expect(page.getByRole("listitem").getByRole("button", { name: /^Écouter le message vocal/ })).toBeVisible();

  const other = await browser.newContext({ permissions: [] });
  const phone = await other.newPage();
  await signIn(phone, issa, "/messages");
  await phone.getByText("Message vocal").click();
  await phone.getByRole("button", { name: /^Écouter le message vocal/ }).click();
  const sound = phone.locator("audio");
  await expect.poll(() => sound.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0.5);
  await expect(phone.getByRole("button", { name: /^Écouter le message vocal/ })).toBeVisible(); // terminé
  // Lecture par morceaux, exigée par les iPhone.
  const src = await sound.getAttribute("src");
  const part = await phone.evaluate(async (url) => {
    const r = await fetch(url, { headers: { Range: "bytes=0-1" }, cache: "no-store" });
    return [r.status, (await r.arrayBuffer()).byteLength, r.headers.get("content-type")];
  }, src!);
  expect(part).toEqual([206, 2, "audio/webm"]);

  await phone.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("", "NotAllowedError"));
  });
  await phone.getByRole("button", { name: "Enregistrer un message vocal" }).click();
  await expect(phone.getByText("Le micro est bloqué.", { exact: false })).toBeVisible();
  await other.close();
});

test("parrainage : lien, inscription, jour offert", async ({ page, browser }) => {
  const awa = await createMember("awa");
  await signIn(page, awa, "/parrainage");
  const link = await page.getByLabel("Votre lien d'invitation").inputValue();
  expect(link).toMatch(/\/inscription\?invitation=[0-9a-f]{10}$/);
  await expect(page.getByRole("link", { name: "Inviter par WhatsApp" })).toHaveAttribute("href", new RegExp(encodeURIComponent("/inscription?invitation=")));

  // Inscription avec le lien ; l'adresse est ensuite confirmée depuis un autre navigateur.
  const guest = await browser.newContext();
  const friend = await guest.newPage();
  const email = `ami.${randomUUID().slice(0, 8)}@velora.test`;
  await friend.goto(new URL(link).pathname + new URL(link).search);
  await expect(friend.getByText("Un membre de VELORA vous invite.")).toBeVisible();
  await friend.getByLabel("Adresse e-mail").fill(email);
  await friend.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await friend.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(friend.getByText("Consultez vos e-mails")).toBeVisible();
  await guest.close();
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = data.users.find((u) => u.email === email)!;
  await admin.auth.admin.updateUserById(user.id, { email_confirm: true });
  const other = await browser.newContext();
  const phone = await other.newPage();
  await phone.goto("/connexion");
  await phone.getByLabel("Adresse e-mail").fill(email);
  await phone.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await phone.getByRole("button", { name: "Se connecter" }).click();
  await phone.waitForURL(/\/bienvenue/);
  await phone.getByLabel("Votre nom").fill("Ami Invité");
  await phone.getByLabel("Nom d'utilisateur").fill(`ami_${randomUUID().slice(0, 8)}`);
  await phone.getByLabel("Date de naissance").fill("1998-03-14");
  await phone.getByLabel("Pays", { exact: true }).selectOption("BF");
  await phone.getByRole("button", { name: "Entrer dans VELORA" }).click();
  await phone.waitForURL(/\/fil/);
  await other.close();
  await page.reload();
  await expect(page.getByText("Pas encore publié")).toBeVisible();

  const db = visitor();
  await db.auth.signInWithPassword({ email, password: PASSWORD });
  await createPost({ db } as Member, "Ma première publication");
  await page.reload();
  await expect(page.getByText("+ 1 jour")).toBeVisible();
});
