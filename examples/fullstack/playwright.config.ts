import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://localhost:4173", trace: "on-first-retry", headless: true },
  webServer: [
    { command: "pnpm dev:backend", port: 3000, reuseExistingServer: false, timeout: 60_000 },
    {
      command: "pnpm build && pnpm preview",
      port: 4173,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
