import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";
import { ASSISTANT_PORT, createMember, PASSWORD } from "../helpers";

test.describe.configure({ mode: "serial" });

type Call = { model: string; system?: string; messages: { role: string; content: string }[] };
const calls: Call[] = [];
let server: Server;
let broken = false;
test.beforeAll(async () => {
  server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const call = JSON.parse(body) as Call;
      calls.push(call);
      const question = call.messages.at(-1)!.content;
      response.writeHead(broken ? 402 : 200, { "content-type": "application/json" });
      response.end(
        JSON.stringify(
          broken
            ? { type: "error", error: { type: "invalid_request_error", message: "no credit" } }
            : {
                id: "msg_1",
                type: "message",
                role: "assistant",
                model: call.model,
                content: [{ type: "text", text: `**Réponse** à : ${question}` }],
                stop_reason: "end_turn",
                stop_sequence: null,
                usage: { input_tokens: 1, output_tokens: 1 },
              },
        ),
      );
    });
  });
  await new Promise<void>((done) => server.listen(ASSISTANT_PORT, "127.0.0.1", done));
});
test.afterAll(() => new Promise((done) => server.close(done)));

test("aide sans compte : questions, WhatsApp et appel", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByRole("link", { name: "Besoin d'aide ?" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Aide et contact" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Écrire sur WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/22672953854\?/);
  await expect(page.getByRole("link", { name: "Appeler" })).toHaveAttribute("href", "tel:+22672953854");
  await page.getByText("J'ai oublié mon mot de passe").click();
  await expect(page.getByText("Recevoir le lien")).toBeVisible();
  await expect(page.getByLabel("Votre question")).toHaveCount(0);
});

test("assistant : conversation d'un membre, panne annoncée", async ({ page }) => {
  const awa = await createMember("awa");
  await page.goto("/connexion?suite=%2Faide");
  await page.getByLabel("Adresse e-mail").fill(awa.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL(/\/aide/);
  await page.getByRole("button", { name: "Comment publier une photo ?" }).click();
  await expect(page.getByText("Réponse à : Comment publier une photo ?")).toBeVisible();
  await page.getByLabel("Votre question").fill("Et pour la supprimer ?");
  await page.getByRole("button", { name: "Envoyer la question" }).click();
  await expect(page.getByText("Réponse à : Et pour la supprimer ?")).toBeVisible();
  const last = calls.at(-1)!;
  expect(last.messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
  expect(last.system).toContain("+226 72 95 38 54");
  // Ni le nom ni l'adresse du membre ne partent vers le service.
  expect(JSON.stringify(calls)).not.toContain(awa.username);
  expect(JSON.stringify(calls)).not.toContain(awa.email);

  broken = true;
  await page.getByLabel("Votre question").fill("Encore une");
  await page.getByRole("button", { name: "Envoyer la question" }).click();
  await expect(page.getByText("L'assistant ne répond pas pour le moment.")).toBeVisible();
  await expect(page.getByLabel("Votre question")).toHaveValue("Encore une");
  await expect(page.getByRole("link", { name: "Écrire sur WhatsApp" })).toBeVisible();
});
