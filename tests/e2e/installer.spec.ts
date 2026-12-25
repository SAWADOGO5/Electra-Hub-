import { expect, test } from "@playwright/test";

test("installer : bouton quand Chrome le propose, étapes sinon", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Installer/ })).toHaveCount(0);
  await page.goto("/installer");
  await expect(page.getByRole("heading", { level: 1, name: "Installer VELORA" })).toBeVisible();
  await expect(page.getByText("Ajouter à l'écran d'accueil")).toBeVisible();
  // Même événement que Chrome sur un vrai téléphone.
  await page.evaluate(() => {
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: async () => {}, userChoice: Promise.resolve({ outcome: "accepted" }) });
    window.dispatchEvent(offer);
  });
  await page.getByRole("button", { name: "Installer VELORA" }).click();
  // Accepté ne veut pas dire installé : la page ne l'affirme pas.
  await expect(page.getByText("Installation demandée.")).toBeVisible();

  const manifest = await (await request.get("/manifest.webmanifest")).json();
  for (const { src, type } of manifest.icons) {
    const icon = await request.get(src);
    expect(icon.headers()["content-type"]).toBe(type);
  }
});

test("installer : la fenêtre de Facebook renvoie vers Chrome, l'iPhone vers Safari", async ({ browser }) => {
  const open = async (userAgent: string) => {
    const page = await (await browser.newContext({ userAgent })).newPage();
    await page.goto("/installer");
    return page;
  };
  const facebook = await open("Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36 [FBAN/FB4A;FBAV/500]");
  await expect(facebook.getByRole("link", { name: "Ouvrir dans Chrome" })).toHaveAttribute("href", /^intent:\/\/localhost:3000\/installer#Intent;scheme=https;package=com\.android\.chrome;end$/);
  const iphone = await open("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1");
  await expect(iphone.getByText("Sur l'écran d'accueil")).toBeVisible();
});

test("Google : pages publiques listées et lisibles, espace des membres fermé", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const robots = await (await request.get("/robots.txt")).text();
  const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]!).pathname);
  expect(paths).toContain("/installer");
  for (const path of paths) {
    // Une vitrine publiée par un autre test peut être dans la liste : elle est permise par « /boutique/ » ou « /produit/ ».
    if (/^\/(boutique|produit)\//.test(path)) continue;
    expect(robots).toContain(`Allow: ${path}$`);
    expect((await request.get(path, { maxRedirects: 0 })).status()).toBe(200);
  }
  expect(robots).toMatch(/^Disallow: \/$/m);
  expect((await request.get("/fil", { maxRedirects: 0 })).status()).toBe(307);
});
