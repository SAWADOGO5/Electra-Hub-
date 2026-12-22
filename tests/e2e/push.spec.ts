import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createMember, createPost, PASSWORD } from "../helpers";

// Le navigateur réduit utilisé par défaut refuse toujours les notifications.
test.use({ channel: "chromium" });

test("notifications du téléphone : silence à l'écran, affichage sinon", async ({ page, context }) => {
  const awa = await createMember("awa");
  const id = await createPost(awa, `Alerte ${randomUUID()}`);
  await context.grantPermissions(["notifications"]);
  // Le programme d'arrière-plan est lisible sans être connecté.
  expect((await page.request.get("/sw.js")).headers()["content-type"]).toContain("javascript");
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(awa.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/fil/);
  const cdp = await context.newCDPSession(page);
  const registered = new Promise<string>((resolve) =>
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId)),
  );
  await cdp.send("ServiceWorker.enable");
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
  });
  const registrationId = await registered;
  const deliver = (message: object) =>
    cdp.send("ServiceWorker.deliverPushMessage", { origin: "http://localhost:3000", registrationId, data: JSON.stringify(message) });
  const shown = () =>
    page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.body, n.data.url]));

  // À l'écran : l'application est prévenue, rien ne s'affiche par-dessus.
  await page.evaluate(() => navigator.serviceWorker.addEventListener("message", () => (document.title = "reçu")));
  await deliver({ title: "VELORA", body: "issa a commenté votre publication.", url: `/publication/${id}`, tag: "a" });
  await expect(page).toHaveTitle("reçu");
  expect(await shown()).toEqual([]);
  // Aucune page de VELORA ouverte : le téléphone affiche la notification.
  await page.goto("about:blank");
  await deliver({ title: "VELORA", body: "issa a commenté votre publication.", url: `/publication/${id}`, tag: "a" });
  await page.waitForTimeout(500);
  await page.goto("/connexion");
  await expect.poll(shown).toEqual([["issa a commenté votre publication.", `/publication/${id}`]]);
});
