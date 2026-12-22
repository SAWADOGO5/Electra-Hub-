import { ASSISTANT_PORT } from "./tests/helpers";
import { defineConfig, devices } from "@playwright/test";

const localBrowser = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    ...devices["Pixel 7"],
    baseURL: "http://localhost:3000",
    locale: "fr-FR",
    screenshot: "only-on-failure",
    launchOptions: {
      // Faux micro autorisé d'avance (un bip régulier), pour essayer les messages vocaux.
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
      ...(localBrowser ? { executablePath: localBrowser } : {}),
    },
  },
  webServer: {
    command: "npm run start", url: "http://localhost:3000", reuseExistingServer: true,
    // Faux service d'IA, ouvert par tests/e2e/aide.spec.ts : aucun appel payant pendant les tests.
    env: { AI_GATEWAY_URL: `http://127.0.0.1:${ASSISTANT_PORT}`, AI_GATEWAY_API_KEY: "test" },
  },
});
