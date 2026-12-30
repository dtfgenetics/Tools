// Mobile perf smoke + annotation a11y e2e for Plant Atlas (puppeteer-core,
// SwiftShader). Run by .github/workflows/plant-atlas-registry.yml; locally:
//   python3 -m http.server 8765 --directory site/public-route-patch &
//   CHROME_PATH=<chrome> node scripts/test-atlas-mobile-perf-browser.mjs
// SwiftShader numbers are a smoke signal only — real-device telemetry is
// collected by a human opening /atlas/?perf=1 (window.plantAtlasPerf.report()).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';
import puppeteer from 'puppeteer-core';

const origin = process.env.ATLAS_BROWSER_ORIGIN || 'http://127.0.0.1:8765';
const threeRoot = resolve('node_modules/three');
const prefix = 'https://cdn.jsdelivr.net/npm/three@0.180.0/';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulate({
    viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
  });
  await page.setCacheEnabled(false);
  await page.setRequestInterception(true);
  page.on('request', async (req) => {
    const url = req.url();
    try {
      if (url.startsWith(prefix)) {
        const path = resolve(threeRoot, url.slice(prefix.length).split('?')[0]);
        const rel = relative(threeRoot, path);
        if (rel.startsWith('..') || isAbsolute(rel)) return await req.abort();
        return await req.respond({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: await readFile(path) });
      }
      if (url.startsWith(origin + '/') || url.startsWith('data:')) return await req.continue();
      return await req.abort();
    } catch { if (!req.isInterceptResolutionHandled()) await req.abort(); }
  });

  await page.goto(origin + '/atlas/?perf=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(
    () => document.querySelector('[data-plant-3d]')?.dataset.controlsReady === 'true',
    { timeout: 90000 },
  );
  // Let several frames render so the monitor has samples.
  await new Promise((r) => setTimeout(r, 3000));
  const report = await page.evaluate(() => window.plantAtlasPerf?.report());
  assert.ok(report, 'window.plantAtlasPerf must exist with ?perf=1');
  assert.ok(report.macro.frames > 0, 'perf monitor sampled macro frames');
  console.log('perf report:', JSON.stringify(report, null, 2));
  // Calibrated mobile budgets (SwiftShader smoke: calls/tris are geometry
  // counts, device-independent; frame time is not asserted on software GL).
  assert.ok(report.macro.maxTriangles <= report.budget.maxTriangles,
    `mobile triangles ${report.macro.maxTriangles} > calibrated budget ${report.budget.maxTriangles}`);
  assert.ok(report.macro.maxCalls <= report.budget.maxCalls,
    `mobile draw calls ${report.macro.maxCalls} > calibrated budget ${report.budget.maxCalls}`);

  // Annotation a11y e2e: focus a pin, Enter opens popover, Escape closes
  // and focus returns to the pin.
  const pin = await page.waitForSelector('.atlas-annotation-marker', { visible: true, timeout: 30000 });
  const pinLabel = await pin.evaluate((el) => el.getAttribute('aria-label'));
  assert.match(pinLabel || '', /annotation pin/);
  await pin.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => document.querySelector('.atlas-annotation-popover')?.hidden === false,
    { timeout: 10000 },
  );
  const expanded = await pin.evaluate((el) => el.getAttribute('aria-expanded'));
  assert.equal(expanded, 'true');
  await page.keyboard.press('Escape');
  await page.waitForFunction(
    () => document.querySelector('.atlas-annotation-popover')?.hidden !== false,
    { timeout: 10000 },
  );
  const focusRestored = await pin.evaluate((el) => document.activeElement === el);
  assert.equal(focusRestored, true, 'Escape must restore focus to the pin');
  assert.deepEqual(errors, [], 'no page errors');
  console.log('Plant Atlas mobile perf smoke + annotation a11y e2e: PASS');
} finally {
  await browser.close();
}
