import { expect, test, type Page } from "@playwright/test";
import { createMember, PASSWORD, type Member } from "../helpers";

async function signIn(page: Page, member: Member, to: string) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(member.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/connexion");
  await page.goto(to);
}
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("page : créer, publier en son nom, suivre, supprimer", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const [awa, issa] = await Promise.all([createMember("commerce"), createMember("client")]);
  const name = `Tissus ${awa.username}`;
  await signIn(page, awa, "/publier");
  await expect(page.getByLabel("Publier en tant que")).toHaveCount(0);
  await page.goto("/menu");
  await page.getByRole("link", { name: "Pages", exact: true }).click();
  await page.getByRole("link", { name: "Créer une page" }).click();
  await page.getByLabel("Nom de la page").fill(name);
  await page.getByLabel("Catégorie").selectOption({ label: "Commerce ou boutique" });
  await page.getByLabel("Présentation").fill("Pagnes de Bobo");
  await page.getByRole("button", { name: "Créer la page" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const url = page.url();

  await page.getByRole("link", { name: "Modifier" }).click();
  await page.getByLabel("Changer la photo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PIXEL });
  await expect(page.getByText("Photo mise à jour.")).toBeVisible();
  await page.getByLabel("Présentation").fill("Pagnes de Bobo-Dioulasso");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Page enregistrée.")).toBeVisible();
  await page.getByRole("link", { name: "Voir la page" }).click();
  await expect(page.getByText("Pagnes de Bobo-Dioulasso")).toBeVisible();

  await page.getByRole("main").getByRole("link", { name: "Publier", exact: true }).click();
  await expect(page.getByLabel("Publier en tant que").locator("option:checked")).toHaveText(`${name} (page)`);
  await expect(page.getByLabel("Qui peut voir ?")).toHaveCount(0);
  await page.getByLabel("Votre publication").fill("Arrivage de pagnes");
  await page.getByRole("button", { name: "Publier", exact: true }).click();
  await expect(page).toHaveURL(url);
  const card = page.getByRole("article").filter({ hasText: "Arrivage de pagnes" });
  await expect(card.getByText(name)).toBeVisible();
  // Couverture changée sur place, puis onglet Photos : un texte seul n'y apparaît pas.
  await page.getByLabel("Changer la couverture").setInputFiles({ name: "fond.png", mimeType: "image/png", buffer: PIXEL });
  await expect(page.getByText("Photo mise à jour.")).toBeVisible();
  await page.getByRole("link", { name: "Photos", exact: true }).click();
  await expect(page.getByText("Aucune photo")).toBeVisible();
  await page.goto(`/publier?page=${url.split("/").pop()}`);
  await page.getByLabel("Ajouter des photos").setInputFiles("public/icons/velora-192.png");
  await page.getByRole("button", { name: "Publier", exact: true }).click();
  await expect(page).toHaveURL(url);
  await page.getByRole("link", { name: "Photos", exact: true }).click();
  await page.getByRole("link", { name: "Voir la photo" }).click();
  await expect(page).toHaveURL(/\/publication\//);
  await page.goto(`/u/${awa.username}`);
  await expect(page.getByText("Vous n'avez encore rien publié")).toBeVisible();

  const other = await browser.newContext();
  const visitor = await other.newPage();
  await signIn(visitor, issa, `/recherche?q=${encodeURIComponent(name)}`);
  await visitor.getByRole("link", { name }).click();
  await visitor.getByRole("button", { name: "S'abonner" }).click();
  await expect(visitor.getByRole("button", { name: "Abonné", exact: true })).toBeVisible();
  await expect(visitor.getByRole("main").getByRole("link", { name: "Message" })).toHaveAttribute("href", `/messages/${awa.username}`);
  await expect(visitor.getByText(`Gérée par @${awa.username}`)).toBeVisible();
  await visitor.goto("/fil?vue=abonnements");
  await visitor.getByRole("article").filter({ hasText: "Arrivage de pagnes" }).getByRole("link", { name, exact: true }).click();
  await expect(visitor).toHaveURL(url);
  await visitor.goto(`${url}/modifier`);
  await expect(visitor.getByLabel("Nom de la page")).toHaveCount(0);

  await page.goto(`${url}/modifier`);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Supprimer la page" }).click();
  await expect(page).toHaveURL(/\/pages$/);
  await expect(page.getByText("Vous n'avez pas encore de page")).toBeVisible();
  await visitor.goto(url);
  await expect(visitor.getByRole("heading", { level: 1, name })).toHaveCount(0);
  await other.close();
});

test("services, compétences et liens : profil et page", async ({ page }) => {
  const awa = await createMember("services");
  await signIn(page, awa, `/u/${awa.username}`);
  await expect(page.getByText("Langue : Français")).toBeVisible();
  await page.getByRole("link", { name: "Ajouter services, compétences et liens" }).click();
  await page.getByLabel("Compétences").fill("couture, broderie");
  await page.getByRole("button", { name: "Ajouter un service" }).click();
  await page.getByLabel("Nom du service 1").fill("Robe sur mesure");
  await page.getByRole("button", { name: "Ajouter un lien" }).click();
  await page.getByLabel("Nom du lien 1").fill("Ma boutique");
  await page.getByLabel("Adresse du lien 1").fill("boutique");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Cette adresse n'est pas correcte")).toBeVisible();
  await expect(page.getByLabel("Nom du service 1")).toHaveValue("Robe sur mesure");
  await page.getByLabel("Adresse du lien 1").fill("maboutique.example");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Profil enregistré.")).toBeVisible();
  await page.goto(`/u/${awa.username}`);
  await expect(page.getByText("Compétences : couture, broderie")).toBeVisible();
  await expect(page.getByText("Robe sur mesure")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ma boutique" })).toHaveAttribute("href", `/lien?vers=${encodeURIComponent("https://maboutique.example/")}`);

  await page.goto("/pages/nouvelle");
  await page.getByLabel("Nom de la page").fill("Atelier Awa");
  await page.getByLabel("Catégorie").selectOption({ label: "Commerce ou boutique" });
  await page.getByLabel("Pays").selectOption({ label: "Burkina Faso" });
  await page.getByRole("button", { name: "Ajouter un service" }).click();
  await page.getByLabel("Nom du service 1").fill("Cours de couture");
  await page.getByLabel("Adresse du service 1").fill("cours.example/couture");
  await page.getByRole("button", { name: "Créer la page" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Atelier Awa" })).toBeVisible();
  await expect(page.getByText("Pays : Burkina Faso")).toBeVisible();
  const [warning] = await Promise.all([page.waitForEvent("popup"), page.getByRole("link", { name: "Cours de couture" }).click()]);
  await expect(warning.getByRole("heading", { name: "Vous quittez VELORA" })).toBeVisible();
});
