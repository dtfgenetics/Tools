import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { validateGlbManifest, inspectGlbHeader, loadValidatedGlb, GLB_GATES } from '../site/public-route-patch/atlas/atlas-glb-loader-v1.js';
import { createPerfMonitor, perfRequested, CALIBRATED_BUDGETS, SPEC_DEFAULT_BUDGETS, BUDGET_GAP_NOTE } from '../site/public-route-patch/atlas/atlas-perf-monitor-v1.js';

const manifest = JSON.parse(fs.readFileSync(
  new URL('../site/public-route-patch/atlas/models/model-manifest-v4.json', import.meta.url), 'utf8'));

test('shipped manifest: GLB fully disabled, every gate reported, nothing loads', async () => {
  const gate = validateGlbManifest(manifest);
  assert.equal(gate.ok, false);
  assert.equal(gate.enabled, false);
  assert.ok(gate.reasons.length >= 5, gate.reasons.join('; '));
  let fetched = false;
  const result = await loadValidatedGlb({
    manifest,
    parse: async () => { throw new Error('must not parse'); },
    fetchImpl: async () => { fetched = true; throw new Error('must not fetch'); },
  });
  assert.equal(result.status, 'disabled');
  assert.equal(fetched, false, 'disabled GLB is never fetched');
});

test('each gate independently blocks loading', () => {
  const good = {
    preferredModel: {
      enabled: true, url: '/atlas/models/specimen.glb', label: 'x',
      license: 'CC-BY-4.0', credit: 'Someone', sha256: 'a'.repeat(64),
      sizeBytes: 1024, triangleCount: 1000, reviewedBy: 'Donald', reviewedAt: '2026-12-24',
    },
  };
  assert.equal(validateGlbManifest(good).ok, true);
  for (const [field, value] of [
    ['enabled', false], ['license', 'pending-approved-asset'], ['credit', null],
    ['url', 'https://evil.example/x.glb'], ['url', '/atlas/models/../secret.glb'],
    ['sha256', 'xyz'], ['sizeBytes', GLB_GATES.maxBytes + 1],
    ['triangleCount', GLB_GATES.maxTriangles + 1], ['reviewedBy', null], ['reviewedAt', 'soon'],
  ]) {
    const tampered = structuredClone(good);
    tampered.preferredModel[field] = value;
    assert.equal(validateGlbManifest(tampered).ok, false, `${field}=${value} must block`);
  }
});

test('GLB header inspection + sha/size rejection before parse', async () => {
  const bytes = new Uint8Array(16);
  bytes.set([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 16, 0, 0, 0]);
  assert.equal(inspectGlbHeader(bytes).ok, true);
  assert.equal(inspectGlbHeader(new Uint8Array([1, 2, 3])).ok, false);
  const badMagic = bytes.slice(); badMagic[0] = 0x58;
  assert.equal(inspectGlbHeader(badMagic).ok, false);

  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const base = {
    preferredModel: {
      enabled: true, url: '/atlas/models/specimen.glb', license: 'CC0', credit: 'x',
      sha256: digest, sizeBytes: 16, triangleCount: 10, reviewedBy: 'Donald', reviewedAt: '2026-12-24',
    },
  };
  const fetchImpl = async () => ({ ok: true, arrayBuffer: async () => bytes.buffer });
  const loaded = await loadValidatedGlb({ manifest: base, fetchImpl, parse: async () => ({ scene: {} }) });
  assert.equal(loaded.status, 'loaded');
  const wrongHash = structuredClone(base);
  wrongHash.preferredModel.sha256 = 'b'.repeat(64);
  const rejected = await loadValidatedGlb({ manifest: wrongHash, fetchImpl, parse: async () => ({ scene: {} }) });
  assert.equal(rejected.status, 'rejected');
  assert.match(rejected.reasons[0], /SHA-256/);
});

test('perf monitor: calibrated budgets, spec-default gap flagged, violations reported', () => {
  assert.equal(perfRequested('?perf=1'), true);
  assert.equal(perfRequested('?perf=0'), false);
  assert.equal(perfRequested(''), false);
  // Calibrated to measured reality (~320 desktop calls, ~125k mobile tris)
  // with headroom; spec defaults sit below reality and the gap is documented.
  assert.ok(CALIBRATED_BUDGETS.desktop.maxCalls >= 320);
  assert.ok(CALIBRATED_BUDGETS.mobile.maxTriangles >= 125_000);
  assert.ok(SPEC_DEFAULT_BUDGETS.desktop.maxCalls < 320);
  assert.match(BUDGET_GAP_NOTE, /below measured reality/);

  let t = 0;
  const renderer = { info: { render: { calls: 180, triangles: 125_000 } } };
  const monitor = createPerfMonitor({ renderer, tier: 'mobile', now: () => (t += 16) });
  for (let i = 0; i < 30; i++) monitor.tick('macro');
  monitor.tick('micro');
  const report = monitor.report();
  assert.equal(report.macro.frames, 30);
  assert.equal(report.macro.maxTriangles, 125_000);
  assert.equal(report.withinBudget, true, report.violations.join('; '));
  renderer.info.render.calls = 999;
  monitor.tick('macro');
  assert.equal(monitor.report().withinBudget, false);
  assert.match(monitor.report().violations[0], /draw calls/);
});
