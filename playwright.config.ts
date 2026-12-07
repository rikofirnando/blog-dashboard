import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const database = process.env.TEST_DATABASE_URL;
const env = {
  ...process.env,
  APP_URL: "http://127.0.0.1:3100",
  ...(database ? {
    DATABASE_URL: database,
    AUTH_SECRET: "playwright-only-auth-secret-24b01ca738f3",
    ENCRYPTION_KEY: "12".repeat(32),
    SMTP_URL: "",
    SMTP_FROM: "",
    UPLOADS_DIR: join(tmpdir(), "riko-blog-playwright-" + process.pid),
    WORKER_HEALTH_PORT: "3101",
    INTERNAL_APP_URL: "http://127.0.0.1:3100",
    TURNSTILE_SITE_KEY: "playwright-fixture-sitekey",
    TURNSTILE_SECRET_KEY: "playwright-fixture-secret",
    NODE_OPTIONS: [process.env.NODE_OPTIONS, "--import=./tests/support/turnstile.mjs"].filter(Boolean).join(" "),
    PUBLIC_REVALIDATE_SECRET: "test-only-public-revalidation-secret",
  } : {}),
};
export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  use: { baseURL: env.APP_URL },
  webServer: [{
    env,
    command: (process.env.PLAYWRIGHT_USE_BUILD === "1" ? "" : "npm run build -- --webpack && ") +
      "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100",
    timeout: 180_000,
    url: env.APP_URL,
  }, ...(database ? [{
    env,
    command: "node --import tsx src/worker/index.ts",
    url: "http://127.0.0.1:3101/health",
  }] : [])],
});
