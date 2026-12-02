import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3170";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 150_000,
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3170",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
