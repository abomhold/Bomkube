import { defineConfig } from '@playwright/test'

// Browser tests for behaviour the spec can only check in a real page (see AGENTS.md).
// Runs against the production build. PW_CHROMIUM points at a preinstalled Chromium when the
// Playwright browser download isn't available (e.g. some sandboxes); CI installs its own.
export default defineConfig({
  testDir: 'e2e',
  timeout: 15_000,
  use: {
    baseURL: 'http://localhost:4174/',
    trace: 'off',
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: {
    command: 'pnpm build && pnpm preview --port 4174 --strictPort',
    url: 'http://localhost:4174/play.html',
    reuseExistingServer: false, // always test the current build
    timeout: 60_000,
  },
})
