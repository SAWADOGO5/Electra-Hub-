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
    ...(localBrowser ? { launchOptions: { executablePath: localBrowser } } : {}),
  },
  webServer: { command: "npm run start", url: "http://localhost:3000", reuseExistingServer: true },
});
