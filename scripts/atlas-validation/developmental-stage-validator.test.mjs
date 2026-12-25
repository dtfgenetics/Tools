// Run: node --test scripts/atlas-validation/developmental-stage-validator.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateDevelopmentalStages, validateStageAvailability, STAGES } from './developmental-stage-validator.mjs';

test('canonical stage list matches specimen controller order', () => {
  assert.deepEqual(STAGES, ['seed','germination','seedling','vegetative','pre_flower','flowering','senescence']);
});
test('valid contiguous availability passes', () => {
  assert.equal(validateStageAvailability({ structureId:'leaves', stageAvailability:['seedling','vegetative'] }).valid, true);
});
test('unknown and duplicate stages rejected', () => {
  assert.equal(validateStageAvailability({ structureId:'x', stageAvailability:['adult'] }).valid, false);
  assert.equal(validateStageAvailability({ structureId:'x', stageAvailability:['seed','seed'] }).valid, false);
  assert.equal(validateStageAvailability({ structureId:'x', stageAvailability:[] }).valid, false);
});
test('non-contiguous availability warns', () => {
  const r = validateStageAvailability({ structureId:'seeds', stageAvailability:['seed','flowering'] });
  assert.equal(r.valid, true);
  assert.match(r.warnings.join(' '), /non-contiguous/);
});
test('real evidence registry passes stage validation', () => {
  const doc = JSON.parse(readFileSync(new URL('../../site/public-route-patch/atlas/data/evidence-registry-v1.json', import.meta.url), 'utf8'));
  const r = validateDevelopmentalStages(doc);
  assert.equal(r.valid, true, r.errors.join(';'));
  assert.ok(r.byStage.flowering.includes('flower_female'));
  assert.ok(r.byStage.seed.includes('seeds'));
});
