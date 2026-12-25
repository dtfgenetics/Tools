// Run: node --test scripts/atlas-validation/botanical-geometry-validator.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBotanicalGeometry } from './botanical-geometry-validator.mjs';

const tetra = {
  positions: [0,0,0, 1,0,0, 0,1,0, 0,0,1],
  indices: [0,2,1, 0,1,3, 0,3,2, 1,2,3],
  normals: [0,0,1, 0,0,1, 0,0,1, 0,0,1],
  metadata: { units: 'mm', expectedComponents: 1, declaredBounds: { min:[0,0,0], max:[1,1,1] } },
};
test('valid indexed tetrahedron passes with stats', () => {
  const r = validateBotanicalGeometry(tetra);
  assert.equal(r.valid, true, r.errors.join(';'));
  assert.equal(r.stats.triangleCount, 4);
  assert.equal(r.stats.components, 1);
});
test('non-finite coordinates rejected', () => {
  const r = validateBotanicalGeometry({ positions: [0,0,0, NaN,0,0, 0,1,0] });
  assert.equal(r.valid, false);
  assert.match(r.errors.join(' '), /non-finite/);
});
test('out-of-range and non-integer indices rejected', () => {
  assert.equal(validateBotanicalGeometry({ positions: tetra.positions, indices: [0,1,99] }).valid, false);
  assert.equal(validateBotanicalGeometry({ positions: tetra.positions, indices: [0,1,1.5] }).valid, false);
});
test('degenerate collinear triangle rejected', () => {
  const r = validateBotanicalGeometry({ positions: [0,0,0, 1,0,0, 2,0,0] });
  assert.equal(r.valid, false);
  assert.match(r.errors.join(' '), /degenerate/);
});
test('disconnected components vs expectedComponents', () => {
  const two = { positions: [0,0,0, 1,0,0, 0,1,0, 5,5,5, 6,5,5, 5,6,5],
    metadata: { units: 'um', expectedComponents: 1 } };
  const r = validateBotanicalGeometry(two);
  assert.equal(r.valid, false);
  assert.equal(r.stats.components, 2);
});
test('declared bounds and maxDimension enforced', () => {
  const r = validateBotanicalGeometry({ ...tetra, metadata: { units:'mm', maxDimension: 0.5 } });
  assert.equal(r.valid, false);
  assert.match(r.errors.join(' '), /scale/);
});
test('non-unit normals warn, missing normals warn', () => {
  const r = validateBotanicalGeometry({ positions: tetra.positions, indices: tetra.indices,
    normals: Array(12).fill(2), metadata: { units: 'mm' } });
  assert.match(r.warnings.join(' '), /not unit/);
  const r2 = validateBotanicalGeometry({ positions: tetra.positions, indices: tetra.indices, metadata:{units:'mm'} });
  assert.match(r2.warnings.join(' '), /no normals/);
});
test('empty geometry rejected', () => {
  assert.equal(validateBotanicalGeometry({ positions: [] }).valid, false);
  assert.equal(validateBotanicalGeometry(null).valid, false);
});
