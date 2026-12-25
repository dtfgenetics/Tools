// Run: node --test scripts/atlas-validation/reference-geometry-generators.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateReferenceGeometry, REFERENCE_STRUCTURES } from './reference-geometry-generators.mjs';
import { validateBotanicalGeometry } from './botanical-geometry-validator.mjs';

test('all 20 Batch-002 structures generate valid geometry', () => {
  assert.equal(REFERENCE_STRUCTURES.length, 20);
  for (const name of REFERENCE_STRUCTURES) {
    const g = generateReferenceGeometry(name);
    const r = validateBotanicalGeometry({ positions: g.positions, indices: g.indices,
      normals: g.normals, metadata: { units: 'normalized' } });
    assert.equal(r.valid, true, `${name}: ${r.errors.join(';')}`);
    assert.equal(g.metadata.semanticName, name);
  }
});
test('deterministic: identical arrays on regeneration', () => {
  const a = generateReferenceGeometry('compound-leaves');
  const b = generateReferenceGeometry('compound-leaves');
  assert.deepEqual([...a.positions], [...b.positions]);
  assert.deepEqual([...a.indices], [...b.indices]);
});
test('canonical IDs exist in real registries where declared', () => {
  const anatomy = JSON.parse(readFileSync(new URL('../../site/public-route-patch/atlas/data/anatomy-registry-v1.json', import.meta.url), 'utf8'));
  const evidence = JSON.parse(readFileSync(new URL('../../site/public-route-patch/atlas/data/evidence-registry-v1.json', import.meta.url), 'utf8'));
  const aIds = new Set(anatomy.structures.map((s) => s.id));
  const eIds = new Set(evidence.structures.map((s) => s.structureId));
  for (const name of REFERENCE_STRUCTURES) {
    const m = generateReferenceGeometry(name).metadata;
    if (m.canonicalAnatomyId) assert.ok(aIds.has(m.canonicalAnatomyId), `${name} anatomy ${m.canonicalAnatomyId}`);
    if (m.canonicalEvidenceId) assert.ok(eIds.has(m.canonicalEvidenceId), `${name} evidence ${m.canonicalEvidenceId}`);
  }
});
test('unknown structure rejected', () => {
  assert.throws(() => generateReferenceGeometry('not-a-structure'), RangeError);
});
