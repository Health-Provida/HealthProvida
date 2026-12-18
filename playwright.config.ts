import { defineConfig } from "@playwright/test";
const remote = process.env.E2E_BASE_URL;
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results/playwright",
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: remote || "http://127.0.0.1:4180",
    channel: process.env.E2E_BROWSER_CHANNEL || undefined,
  },
  webServer: remote
    ? undefined
    : {
        command: "node e2e/preview.mjs",
        url: "http://127.0.0.1:4180",
        timeout: 30_000,
      },
});
