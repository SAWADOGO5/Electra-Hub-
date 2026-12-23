import { spawn, type ChildProcess } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { admin, createMember, PASSWORD, type Member } from "../helpers";

async function signIn(page: Page, member: Pick<Member, "email">, next: string) {
  await page.goto(`/connexion?suite=${encodeURIComponent(next)}`);
  await page.getByLabel("Adresse e-mail").fill(member.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname === next);
}

test("un script injecté ne s'exécute pas, et le site ne s'ouvre pas dans un autre", async ({ page, request }) => {
  const first = (await request.get("/connexion")).headers()["content-security-policy"]!;
  const second = (await request.get("/connexion")).headers()["content-security-policy"]!;
  expect(first).toContain("frame-ancestors 'none'");
  expect(first.match(/script-src[^;]*/)![0]).not.toContain("unsafe-inline");
  expect(first.match(/nonce-[^']+/)![0]).not.toBe(second.match(/nonce-[^']+/)![0]);
  await page.route("**/connexion", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace("</body>", "<script>window.pirate = 1</script><img src=x onerror='window.pirate = 2'></body>") });
  });
  await page.goto("/connexion");
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { pirate?: number }).pirate)).toBeUndefined();
});

test("aide instantanée sans compte, et contact quand elle ne sait pas", async ({ page }) => {
  await page.goto("/aide");
  const help = page.getByRole("region", { name: "Aide instantanée" });
  await help.getByLabel("Votre problème").fill("jarrive pas a me connecter mot de passe oublier");
  await expect(help.getByRole("heading", { name: "J'ai oublié mon mot de passe" })).toBeVisible();
  await expect(help.getByRole("link", { name: "Choisir un nouveau mot de passe" })).toHaveAttribute("href", "/mot-de-passe-oublie");
  await help.getByLabel("Votre problème").fill("capitale du Mali");
  await expect(help.getByRole("link", { name: "Écrire sur WhatsApp" })).toBeVisible();
});

test("lien d'un membre : alerte avant de quitter VELORA", async ({ page }) => {
  const awa = await createMember("awa");
  await signIn(page, awa, "/fil");
  await page.goto(`/lien?vers=${encodeURIComponent("https://velora-gagner.com/x")}`);
  await expect(page.getByText("velora-gagner.com", { exact: true })).toBeVisible();
  await expect(page.getByText("ce n'est pas VELORA")).toBeVisible();
  await expect(page.getByRole("link", { name: "Continuer vers ce site" })).toHaveAttribute("href", "https://velora-gagner.com/x");
  await page.goto(`/lien?vers=${encodeURIComponent("http://localhost:3000//evil.com")}`);
  await expect(page).toHaveURL(/localhost:3000\/fil$/);
  await page.goto(`/lien?vers=${encodeURIComponent("javascript:alert(1)")}`);
  await expect(page.getByRole("link", { name: "Continuer vers ce site" })).toHaveCount(0);
});

test("Marché : produit interdit refusé, produit douteux relu par la modération", async ({ page, browser }) => {
  const [awa, chef] = await Promise.all([createMember("awa"), createMember("chef")]);
  await admin.from("user_roles").insert({ user_id: chef.id, role: "moderator" });
  await signIn(page, awa, "/marche/vendre");
  await page.getByLabel("Titre").fill("Cocaïne");
  await page.getByLabel("Prix").fill("1000");
  await page.getByLabel("Catégorie").selectOption("other");
  await page.getByLabel("Ville").fill("Ouagadougou");
  await page.getByLabel("Photos de l'article").setInputFiles("public/icons/velora-512.png");
  await page.getByRole("button", { name: "Mettre en vente" }).click();
  await expect(page.getByText("produit ou d'un service interdit")).toBeVisible();
  const title = `Pistolet à colle ${awa.username.slice(-8)}`;
  await page.getByLabel("Titre").fill(title);
  await page.getByRole("button", { name: "Mettre en vente" }).click();
  await expect(page.getByText("Annonce en vérification.")).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await signIn(other, chef, "/moderation");
  const item = other.getByRole("listitem").filter({ hasText: title }).filter({ hasText: "Annonce cachée" });
  await expect(item.getByLabel("Motif")).toHaveValue("illegal");
  await item.getByRole("button", { name: "Autoriser l'annonce" }).click();
  await expect(item).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Annonce en vérification.")).toHaveCount(0);
});

test.describe("anti-robot, quand la clé de site est réglée", () => {
  const url = "http://localhost:3010";
  let server: ChildProcess;
  test.beforeAll(async ({ request }) => {
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3010"], { env: { ...process.env, TURNSTILE_SITE_KEY: "cle-de-test" }, stdio: "ignore" });
    await expect.poll(() => request.get(`${url}/connexion`).then((r) => r.ok(), () => false), { timeout: 20_000 }).toBe(true);
  });
  test.afterAll(() => {
    server.kill();
  });
  test("la preuve part avec le formulaire et se renouvelle après une erreur", async ({ page }) => {
    // Faux service Turnstile : même contrat, aucun appel extérieur.
    await page.route("https://challenges.cloudflare.com/**", (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: `let n = 0; window.turnstile = {
          render(box, o) { box.innerHTML = '<p>robot ' + o.sitekey + '</p><input type="hidden" name="cf-turnstile-response" value="preuve-0">'; window.box = box; window.robot = o; return "w"; },
          reset() { window.box.querySelector("input").value = "preuve-" + ++n; }, remove() {} };`,
      }),
    );
    for (const path of ["/inscription", "/mot-de-passe-oublie", "/connexion"]) {
      await page.goto(url + path);
      await expect(page.getByText("robot cle-de-test")).toBeVisible();
    }
    await page.getByLabel("Adresse e-mail").fill("personne@velora.test");
    await page.getByLabel("Mot de passe", { exact: true }).fill("Mauvais-mot-de-passe");
    // Rien ne part avant la coche verte.
    await expect(page.getByRole("button", { name: "Vérification anti-robot…" })).toBeDisabled();
    await page.evaluate(() => (window as unknown as { robot: { callback: () => void } }).robot.callback());
    const sent = page.waitForRequest((r) => r.method() === "POST" && r.url().includes("/connexion"));
    await page.getByRole("button", { name: "Se connecter" }).click();
    expect((await sent).postData()).toContain("preuve-0");
    await expect(page.getByText("Adresse e-mail ou mot de passe incorrect.")).toBeVisible();
    await expect(page.locator("[name=cf-turnstile-response]")).toHaveValue("preuve-1");
    // Nouvelle preuve attendue, et la saisie est gardée.
    await expect(page.getByRole("button", { name: "Vérification anti-robot…" })).toBeDisabled();
    await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveValue("Mauvais-mot-de-passe");
  });
});
