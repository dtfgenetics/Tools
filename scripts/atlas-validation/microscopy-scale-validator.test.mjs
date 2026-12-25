// Run: node --test scripts/atlas-validation/microscopy-scale-validator.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMicroscopySpecimen, validateMicroscopyRegistry, scaleBarChoice } from './microscopy-scale-validator.mjs';
// Values copied from atlas-microscopy-v1.js MICRO_SPECIMENS (verified in repo).
const MICRO = {
  trichome_capitate: { umPerUnit: 100, sizeUm: [150, 500] },
  stomata: { umPerUnit: 10, sizeUm: [18, 32] },
  pollen: { umPerUnit: 100, sizeUm: [20, 35] },
  root_hair: { umPerUnit: 100, sizeUm: [80, 1500] },
};
test('real micro specimens are scale-consistent', () => {
  const r = validateMicroscopyRegistry(MICRO);
  assert.equal(r.valid, true, r.errors.join(';'));
  assert.deepEqual(r.derived.trichome_capitate.sizeUnits, [1.5, 5]);
  assert.deepEqual(r.derived.stomata.sizeUnits, [1.8, 3.2]);
});
test('invalid scale declarations rejected', () => {
  assert.equal(validateMicroscopySpecimen({ id:'x', umPerUnit: 0, sizeUm: [1,2] }).valid, false);
  assert.equal(validateMicroscopySpecimen({ id:'x', umPerUnit: 100, sizeUm: [50,10] }).valid, false);
  assert.equal(validateMicroscopySpecimen({ id:'x', umPerUnit: 100, sizeUm: [0,10] }).valid, false);
  assert.equal(validateMicroscopySpecimen({ id:'x', umPerUnit: 1, sizeUm: [10,9000] }).valid, false); // exceeds far plane
});
test('scale bar picks nice steps and labels mm at 1000um', () => {
  const near = scaleBarChoice({ distance: 2, viewportHeightPx: 800, umPerUnit: 100 });
  assert.ok([1,2,5,10,20,50,100,200,500,1000].includes(near.chosenUm));
  assert.ok(near.barWidthPx >= 24 && near.barWidthPx <= 180);
  const far = scaleBarChoice({ distance: 120, viewportHeightPx: 800, umPerUnit: 100 });
  assert.equal(far.label, '1.0 mm');
  assert.throws(() => scaleBarChoice({ distance: 0, viewportHeightPx: 800, umPerUnit: 100 }), RangeError);
});
