// playwright.config.mjs v1.0.0 (Batch 004) — configurable, NOT a required
// repository gate (AGENTS.md: do not add Playwright as a required gate).
// Existing required browser harness: scripts/test-atlas-mobile-perf-browser.mjs
// (puppeteer-core + SwiftShader). Run this suite manually where Playwright is
// installed:  ATLAS_BASE_URL=http://127.0.0.1:8765 npx playwright test \
//   --config scripts/atlas-validation/e2e/playwright.config.mjs
// Status in this repo: NOT RUN (Playwright is not a dependency; zero-dep rule).
export default {
  testDir: '.',
  timeout: 90_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  use: {
    baseURL: process.env.ATLAS_BASE_URL || 'http://127.0.0.1:8765',
    headless: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    launchOptions: { args: [
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
      '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
      '--disable-dev-shm-usage', '--no-sandbox',
    ] },
  },
  projects: [
    { name: 'mobile-chromium', use: {
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      deviceScaleFactor: 2 } },
    { name: 'desktop-chromium', use: { viewport: { width: 1280, height: 800 } } },
  ],
};
