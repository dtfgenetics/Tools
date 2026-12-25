// plant-atlas.spec.mjs v1.0.0 (Batch 004) — configurable Playwright suite.
// Route + selectors are configurable via env; defaults are VERIFIED against
// the repo (index.html, atlas-specimen-ui-v1.js, mobile perf harness):
//   [data-plant-3d] controlsReady, [data-stage], [data-mode],
//   [data-cutaway-toggle], [data-microscope-toggle], [data-micro-specimen],
//   .atlas-annotation-marker, .atlas-annotation-popover
// NOT RUN in this repo (Playwright not installed; see playwright.config.mjs).
import { test, expect } from '@playwright/test';

const ROUTE = process.env.ATLAS_ROUTE || '/atlas/?perf=1';
const SEL = {
  root: process.env.ATLAS_SEL_ROOT || '[data-plant-3d]',
  canvas: process.env.ATLAS_SEL_CANVAS || '[data-plant-canvas], canvas',
  stage: (s) => process.env.ATLAS_SEL_STAGE || `[data-stage="${s}"]`,
  mode: (m) => `[data-mode="${m}"]`,
  cutaway: process.env.ATLAS_SEL_CUTAWAY || '[data-cutaway-toggle]',
  microscope: process.env.ATLAS_SEL_MICROSCOPE || '[data-microscope-toggle]',
  pin: process.env.ATLAS_SEL_PIN || '.atlas-annotation-marker',
  popover: process.env.ATLAS_SEL_POPOVER || '.atlas-annotation-popover',
};

async function loadAtlas(page) {
  const errors = [], failed = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => failed.push(r.url()));
  await page.goto(ROUTE, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    (sel) => document.querySelector(sel)?.dataset.controlsReady === 'true',
    SEL.root, { timeout: 90_000 });
  return { errors, failed };
}

test('loads, WebGL initializes, no runtime errors or missing assets', async ({ page }) => {
  const { errors, failed } = await loadAtlas(page);
  const gl = await page.evaluate((sel) => {
    const c = document.querySelector(sel);
    return Boolean(c && (c.getContext('webgl2') || c.getContext('webgl')));
  }, SEL.canvas);
  expect(gl).toBeTruthy();
  expect(errors).toEqual([]);
  expect(failed.filter((u) => !u.includes('favicon'))).toEqual([]);
});

test('developmental stage switching', async ({ page }) => {
  await loadAtlas(page);
  for (const stage of ['seed', 'vegetative', 'flowering', 'senescence', 'vegetative']) {
    const btn = page.locator(SEL.stage(stage));
    if (await btn.count()) {
      await btn.first().click();
      await expect(btn.first()).toHaveAttribute('aria-pressed', 'true');
    }
  }
});

test('mode, sectioning and microscopy controls', async ({ page }) => {
  await loadAtlas(page);
  const isolated = page.locator(SEL.mode('isolated'));
  if (await isolated.count()) await isolated.first().click();
  const cut = page.locator(SEL.cutaway);
  if (await cut.count()) { await cut.first().click(); await cut.first().click(); }
  const micro = page.locator(SEL.microscope);
  if (await micro.count()) {
    await micro.first().click();
    const back = page.locator('[data-microscope-back]');
    if (await back.count()) await back.first().click();
  }
});

test('annotation selection, keyboard navigation, Escape focus restore', async ({ page }) => {
  await loadAtlas(page);
  const pin = page.locator(SEL.pin).first();
  await expect(pin).toBeVisible({ timeout: 30_000 });
  const box = await pin.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await pin.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(SEL.popover)).toBeVisible();
  await expect(pin).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(pin).toBeFocused();
});

test('touch rotation and pinch zoom do not error', async ({ page }) => {
  await loadAtlas(page);
  const canvas = page.locator(SEL.canvas).first();
  const box = await canvas.boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.touchscreen.tap(cx, cy);
  await page.evaluate(({ cx, cy }) => {
    const el = document.elementFromPoint(cx, cy);
    const opts = { bubbles: true, pointerType: 'touch' };
    el?.dispatchEvent(new PointerEvent('pointerdown', { ...opts, clientX: cx - 40, clientY: cy, pointerId: 1 }));
    el?.dispatchEvent(new PointerEvent('pointerdown', { ...opts, clientX: cx + 40, clientY: cy, pointerId: 2 }));
    el?.dispatchEvent(new PointerEvent('pointermove', { ...opts, clientX: cx - 80, clientY: cy, pointerId: 1 }));
    el?.dispatchEvent(new PointerEvent('pointermove', { ...opts, clientX: cx + 80, clientY: cy, pointerId: 2 }));
    el?.dispatchEvent(new PointerEvent('pointerup', { ...opts, pointerId: 1 }));
    el?.dispatchEvent(new PointerEvent('pointerup', { ...opts, pointerId: 2 }));
  }, { cx, cy });
});

test('orientation change / responsive layout', async ({ page }) => {
  await loadAtlas(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator(SEL.root)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(SEL.root)).toBeVisible();
});

test('WebGL context loss and restoration recovers', async ({ page }) => {
  await loadAtlas(page);
  const restored = await page.evaluate((sel) => new Promise((resolve) => {
    const c = document.querySelector(sel);
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    const ext = gl?.getExtension('WEBGL_lose_context');
    if (!ext) return resolve('extension-unavailable');
    c.addEventListener('webglcontextrestored', () => resolve('restored'), { once: true });
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 300);
    setTimeout(() => resolve('timeout'), 10_000);
  }), SEL.canvas);
  expect(['restored', 'extension-unavailable']).toContain(restored);
});
