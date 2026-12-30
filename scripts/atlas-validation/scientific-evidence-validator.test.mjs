// Run: node --test scripts/atlas-validation/scientific-evidence-validator.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateScientificEvidence, validateEvidenceEntry, normalizeTier,
  REPRESENTATION_TYPE_TO_TIER } from './scientific-evidence-validator.mjs';

test('representationType maps explicitly to registry evidenceTier', () => {
  assert.equal(REPRESENTATION_TYPE_TO_TIER['measured-observation'], 'measured');
  assert.equal(normalizeTier({ representationType: 'supported-representation' }), 'supported_representation');
  assert.equal(normalizeTier({ representationType: 'illustrative-approximation' }), 'illustrative_approximation');
  assert.equal(normalizeTier({ evidenceTier: 'measured' }), 'measured');
  assert.equal(normalizeTier({ evidenceTier: 'bogus' }), null);
});
test('tier disagreement rejected', () => {
  const r = validateEvidenceEntry({ structureId:'x', displayName:'X', evidenceTier:'measured',
    representationType:'illustrative-approximation', reviewStatus:'unreviewed',
    sources:[{citation:'Real citation', supports:['geometry']}], measurements:{a:{min:1,max:2,typical:1.5,unit:'mm'}} });
  assert.equal(r.valid, false);
});
test('measured tier requires non-null measurement; null never invented', () => {
  const base = { structureId:'x', displayName:'X', evidenceTier:'measured', reviewStatus:'unreviewed',
    sources:[{citation:'Real citation', supports:['geometry']}] };
  assert.equal(validateEvidenceEntry({ ...base, measurements:{ a: null } }).valid, false);
  assert.equal(validateEvidenceEntry({ ...base, measurements:{ a:{min:1,max:2,typical:3,unit:'mm'} } }).valid, false);
  assert.equal(validateEvidenceEntry({ ...base, measurements:{ a:{min:1,max:2,typical:1.5,unit:'mm'} } }).valid, true);
});
test('approved requires reviewer/date and non-placeholder citations', () => {
  const base = { structureId:'x', displayName:'X', evidenceTier:'supported_representation', reviewStatus:'approved' };
  assert.equal(validateEvidenceEntry({ ...base, sources:[{citation:'placeholder — replace', supports:['geometry']}] }).valid, false);
  assert.equal(validateEvidenceEntry({ ...base, reviewedBy:'Donald', reviewedAt:'2026-12-24',
    sources:[{citation:'Real citation', supports:['geometry']}] }).valid, true);
});
test('real evidence registry validates (16 entries)', () => {
  const doc = JSON.parse(readFileSync(new URL('../../site/public-route-patch/atlas/data/evidence-registry-v1.json', import.meta.url), 'utf8'));
  const r = validateScientificEvidence(doc);
  assert.equal(r.valid, true, r.errors.join(';'));
  assert.equal(Object.values(r.tierCounts).reduce((a,b)=>a+b,0), 16);
});
