import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 90000,
  expect: { timeout: 15000 },
  outputDir: "../tests/artifacts/results",
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:8080",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE },
    headless: true,
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
