// v1.0.1 defect-correction regression tests. Run via npm run test:atlas-validation
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateBotanicalGeometry } from './botanical-geometry-validator.mjs';
import { validateStageAvailability, validateStageTransitions } from './developmental-stage-validator.mjs';
import { validateMicroscopySpecimen, scaleBarChoice } from './microscopy-scale-validator.mjs';
import { validateEvidenceEntry, validateAnatomicalReferenceSet, isPlaceholderCitation } from './scientific-evidence-validator.mjs';

test('geometry: non-integer indices skipped before union-find, report returned', () => {
  const r = validateBotanicalGeometry({ positions:[0,0,0, 1,0,0, 0,1,0, 5,5,5, 6,5,5, 5,6,5],
    indices:[0,1,2, 3.5,4,5], metadata:{units:'mm',expectedComponents:1} });
  assert.equal(r.valid,false); assert.equal(r.stats.components,1);
});
test('geometry: invalid vertexRange reported, valid range restricts triangles', () => {
  const pos=[0,0,0, 1,0,0, 0,1,0, 5,5,5, 6,5,5, 5,6,5];
  assert.equal(validateBotanicalGeometry({positions:pos,metadata:{units:'mm',vertexRange:[0,99]}}).valid,false);
  assert.equal(validateBotanicalGeometry({positions:pos,metadata:{units:'mm',vertexRange:[2,1]}}).valid,false);
  const ok=validateBotanicalGeometry({positions:pos,metadata:{units:'mm',vertexRange:[0,3],expectedComponents:1}});
  assert.equal(ok.stats.components,1);
});
test('geometry: malformed input returns report, never throws; non-finite vertex keeps index alignment', () => {
  for (const bad of [null,42,'x',{positions:'nope'},{positions:[0,0,0],indices:{}},{positions:[0,0]}]) {
    const r=validateBotanicalGeometry(bad); assert.equal(typeof r.valid,'boolean'); assert.ok(Array.isArray(r.errors));
  }
  const r=validateBotanicalGeometry({positions:[0,0,0, NaN,0,0, 0,1,0, 0,0,1],indices:[0,2,3],metadata:{units:'mm'}});
  assert.equal(r.valid,false); assert.match(r.errors.join(' '),/non-finite/);
});
test('stage: contradictory presence is error; self/backward transitions rejected', () => {
  assert.equal(validateStageAvailability({structureId:'x',stageAvailability:['seedling'],absentStages:['seedling']}).valid,false);
  assert.equal(validateStageTransitions([{from:'seed',to:'seed'}]).valid,false);
  assert.equal(validateStageTransitions([{from:'flowering',to:'seedling'}]).valid,false);
  assert.equal(validateStageTransitions([{from:'seed',to:'germination'}]).valid,true);
  assert.equal(validateStageTransitions([{from:'seed',to:'adult'}]).valid,false);
});
test('microscopy: tolerance validated; overflow arithmetic rejected', () => {
  assert.equal(validateMicroscopySpecimen({id:'x',umPerUnit:100,sizeUm:[10,20]},{relativeTolerance:NaN}).valid,false);
  assert.equal(validateMicroscopySpecimen({id:'x',umPerUnit:100,sizeUm:[10,20]},{relativeTolerance:1.5}).valid,false);
  assert.equal(validateMicroscopySpecimen({id:'x',umPerUnit:1e-308,sizeUm:[1e308,1e308]}).valid,false);
  assert.throws(()=>scaleBarChoice({distance:1e308,viewportHeightPx:800,umPerUnit:1e308}),RangeError);
});
test('evidence: placeholder detection + production/fixture modes', () => {
  assert.ok(isPlaceholderCitation('Placeholder — replace with citation'));
  assert.ok(isPlaceholderCitation(''));
  const entry={structureId:'x',displayName:'X',evidenceTier:'supported_representation',reviewStatus:'unreviewed',
    sources:[{citation:'TODO citation',supports:['geometry']}],measurements:{}};
  assert.equal(validateEvidenceEntry(entry).valid,true); // warning in any mode
  assert.equal(validateEvidenceEntry(entry,{mode:'production'}).valid,false);
  assert.equal(validateEvidenceEntry({...entry,_fixture:true},{mode:'production'}).valid,false);
  assert.equal(validateEvidenceEntry({...entry,licensingStatus:'bogus'}).valid,false);
});
test('fixtures: _fixture + licensingStatus present, relationships resolve', () => {
  const fx=JSON.parse(readFileSync(new URL('./anatomical-reference-fixtures.json',import.meta.url),'utf8'));
  assert.ok(fx.records.every(r=>r._fixture===true && r.licensingStatus));
  const r=validateAnatomicalReferenceSet(fx.records,{mode:'fixture'});
  assert.equal(r.valid,true,r.errors.join(';'));
  assert.equal(validateAnatomicalReferenceSet(fx.records,{mode:'production'}).valid,false);
  const schema=JSON.parse(readFileSync(new URL('./anatomical-reference.schema.json',import.meta.url),'utf8'));
  assert.ok(schema.properties._fixture && schema.properties.licensingStatus);
});
