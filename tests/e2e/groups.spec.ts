import { expect, test, type Page } from "@playwright/test";
import { createMember, PASSWORD, type Member } from "../helpers";

async function signIn(page: Page, member: Pick<Member, "email">, next: string) {
  await page.goto(`/connexion?suite=${encodeURIComponent(next)}`);
  await page.getByLabel("Adresse e-mail").fill(member.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname === next);
}

test("groupe : créer, discuter, inviter par lien, régler, retirer", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const [awa, issa, lina] = await Promise.all([createMember("awa"), createMember("issa"), createMember("lina")]);
  await issa.db.from("follows").insert({ follower_id: issa.id, following_id: awa.id });
  await signIn(page, awa, "/messages");
  await page.getByRole("link", { name: "Nouveau groupe" }).click();
  await page.getByLabel("Nom du groupe").fill("Famille");
  await page.getByRole("checkbox", { name: /issa Test/ }).check();
  await page.getByRole("button", { name: "Créer le groupe" }).click();
  await expect(page.getByText("Vous avez créé le groupe")).toBeVisible();
  await expect(page.getByText("issa Test a rejoint le groupe")).toBeVisible();
  await page.getByLabel("Votre message").fill("Bonjour la famille");
  await page.getByRole("button", { name: "Envoyer le message" }).click();

  const [second, third] = await Promise.all([browser.newContext(), browser.newContext()]);
  const [phone, other] = await Promise.all([second.newPage(), third.newPage()]);
  await signIn(phone, issa, "/messages");
  await phone.getByText("awa Test : Bonjour la famille").click();
  await expect(phone.getByRole("link", { name: "awa Test" })).toBeVisible();
  await phone.getByLabel("Votre message").fill("Salut Awa");
  await phone.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.getByText("Salut Awa")).toBeVisible({ timeout: 12_000 });

  await page.getByRole("link", { name: /Options du groupe/ }).click();
  await page.getByRole("button", { name: "Créer un lien" }).click();
  const link = new URL(await page.getByLabel("Lien du groupe").inputValue()).pathname;
  await signIn(other, lina, link);
  await other.getByRole("button", { name: "Rejoindre le groupe" }).click();
  await expect(other.getByText("Vous avez rejoint le groupe")).toBeVisible();
  await expect(other.getByText("Bonjour la famille")).toHaveCount(0);

  await page.getByLabel("Description").fill("Nouvelles de la maison");
  await page.getByLabel("Seuls les administrateurs peuvent écrire").check();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Groupe enregistré.")).toBeVisible();
  await expect(phone.getByText("Seuls les administrateurs du groupe peuvent écrire.")).toBeVisible({ timeout: 12_000 });

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Photo du groupe").setInputFiles("public/icons/velora-192.png");
  await expect(page.getByText("Photo mise à jour.")).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: "issa Test" }).getByRole("button", { name: "Retirer", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Membres (2)" })).toBeVisible();
  await expect(phone.getByText("Vous n'êtes plus membre de ce groupe.")).toBeVisible({ timeout: 12_000 });

  other.on("dialog", (dialog) => dialog.accept());
  await other.getByRole("link", { name: /Options du groupe/ }).click();
  await expect(other.getByRole("button", { name: "Créer un lien" })).toHaveCount(0);
  await other.getByRole("switch", { name: /Sourdine/ }).click();
  await expect(other.getByRole("switch", { name: /Sourdine/ })).toBeChecked();
  await other.getByRole("button", { name: "Quitter le groupe" }).click();
  await other.waitForURL("**/messages");
  await expect(other.getByText("Famille")).toHaveCount(0);
  await Promise.all([second.close(), third.close()]);
});

test("numéro : l'ajouter, trouver, choisir dans les contacts, inviter", async ({ page, browser }) => {
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  const local = `7${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  await signIn(page, awa, "/numero");
  await page.getByLabel("Mon numéro").fill(local);
  await page.getByRole("button", { name: "Enregistrer mon numéro" }).click();
  await expect(page.getByText("Numéro enregistré.")).toBeVisible();

  const second = await browser.newContext();
  const phone = await second.newPage();
  // Répertoire simulé : la vraie fenêtre de choix n'existe que sur un téléphone Android.
  await phone.addInitScript((tel) => {
    Object.defineProperty(navigator, "contacts", { configurable: true, value: { select: async () => [{ tel: [tel] }] } });
  }, `+226 ${local}`);
  await signIn(phone, issa, "/numero");
  await phone.getByLabel("Numéro de la personne").fill("123");
  await phone.getByRole("button", { name: "Chercher" }).click();
  await expect(phone.getByText("Vérifiez le numéro.", { exact: false })).toBeVisible();
  await phone.getByRole("button", { name: "Choisir dans mes contacts" }).click();
  await expect(phone.getByText(`@${awa.username}`)).toBeVisible();
  await phone.getByRole("link", { name: "Message", exact: true }).click();
  await expect(phone.getByLabel("Votre message")).toBeVisible();

  await page.getByRole("button", { name: "Retirer mon numéro" }).click();
  await expect(page.getByRole("button", { name: "Retirer mon numéro" })).toHaveCount(0);
  await phone.goto("/numero");
  await phone.getByLabel("Numéro de la personne").fill(local);
  await phone.getByRole("button", { name: "Chercher" }).click();
  await expect(phone.getByRole("link", { name: "L'inviter par WhatsApp" })).toHaveAttribute("href", new RegExp(`wa\\.me/226${local}\\?text=`));
  await second.close();
});
