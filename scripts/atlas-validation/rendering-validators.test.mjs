// Run: node --test scripts/atlas-validation/rendering-validators.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from './rendering-validators.mjs';
import { generateReferenceGeometry } from './reference-geometry-generators.mjs';

const tetra = { positions: [0,0,0, 1,0,0, 0,1,0, 0,0,1],
  indices: [0,2,1, 0,1,3, 0,3,2, 1,2,3], metadata: { units: 'mm' } };
test('watertight tetrahedron; open triangle is not', () => {
  assert.equal(R.validateMeshIntegrity(tetra, { requireWatertight: true }).stats.watertight, true);
  const open = R.validateMeshIntegrity({ positions: [0,0,0, 1,0,0, 0,1,0], indices: [0,1,2], metadata:{units:'mm'} },
    { requireWatertight: true });
  assert.equal(open.valid, false);
  assert.equal(open.stats.boundaryEdges, 3);
});
test('geometry and texture budgets', () => {
  assert.equal(R.validateGeometryBudget({ triangleCount: 10, vertexCount: 5 }, { maxTriangles: 5 }).valid, false);
  assert.equal(R.estimateTextureMemoryBytes({ width: 1024, height: 1024, mipmaps: false }), 1024*1024*4);
  assert.ok(R.estimateTextureMemoryBytes({ width: 1024, height: 1024 }) > 1024*1024*4);
  assert.equal(R.validateTextureBudget([{ width: 4096, height: 4096 }], 1024).valid, false);
  assert.throws(() => R.estimateTextureMemoryBytes({ width: 0, height: 4 }), RangeError);
});
test('disposal tracker detects leaks', () => {
  const t = new R.DisposalTracker(); let disposed = 0;
  t.register('a', { dispose: () => disposed++ }); t.register('b', { dispose: () => disposed++ });
  assert.equal(t.assertNoLeaks().valid, false);
  t.dispose('a'); t.disposeAll();
  assert.equal(disposed, 2); assert.equal(t.assertNoLeaks().valid, true);
});
test('clipping plane math', () => {
  const plane = { normal: [0, 1, 0], constant: -0.5 };
  assert.equal(R.validateClippingPlane(plane).valid, true);
  assert.equal(R.validateClippingPlane({ normal: [0, 2, 0], constant: 0 }).valid, false);
  assert.equal(R.sphereClippedByPlane(plane, [0, 0, 0], 0.1), 'fully-clipped');
  assert.equal(R.sphereClippedByPlane(plane, [0, 1, 0], 0.1), 'fully-visible');
  assert.equal(R.sphereClippedByPlane(plane, [0, 0.5, 0], 0.1), 'intersecting');
});
test('annotation projection: identity VP maps center, behind culled', () => {
  const I = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
  const c = R.projectToScreen([0, 0, 0], I, { width: 800, height: 600 });
  assert.deepEqual(c.screen, [400, 300]); assert.equal(c.visible, true);
  const off = R.projectToScreen([2, 0, 0], I, { width: 800, height: 600 });
  assert.equal(off.visible, false);
});
test('camera bounds and LOD', () => {
  assert.equal(R.validateCameraBounds({ near: 0.05, far: 50, fovDeg: 40 }, { distance: 3, radius: 1 }).valid, true);
  assert.equal(R.validateCameraBounds({ near: 1, far: 0.5, fovDeg: 40 }).valid, false);
  const tiers = [{ name: 'lod0', maxDistance: 5 }, { name: 'lod1', maxDistance: 15 }, { name: 'lod2', maxDistance: Infinity }];
  assert.equal(R.validateLodTiers(tiers).valid, true);
  assert.equal(R.selectLod(3, tiers), 'lod0');
  assert.equal(R.selectLod(100, tiers), 'lod2');
});
test('deterministic generation hash stable, differs per structure', () => {
  const a = R.hashGeometry(generateReferenceGeometry('trichomes'));
  const b = R.hashGeometry(generateReferenceGeometry('trichomes'));
  const c = R.hashGeometry(generateReferenceGeometry('stomata'));
  assert.equal(a, b); assert.notEqual(a, c);
});
test('invalid asset handling: disabled manifest not loadable', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../site/public-route-patch/atlas/models/model-manifest-v4.json', import.meta.url), 'utf8'));
  const entry = manifest.preferredModel;
  assert.equal(entry.enabled, false);
  const r = R.validateAssetManifestEntry(entry);
  assert.equal(r.loadable, false);
  assert.equal(R.validateAssetManifestEntry({ enabled: true, url: 'x.glb', license: 'pending' }).valid, false);
  assert.equal(R.validateAssetManifestEntry({ enabled: true, url: 'x.glb', license: 'CC0' }).loadable, true);
});
