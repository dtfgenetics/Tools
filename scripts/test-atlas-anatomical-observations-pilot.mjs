import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../site/public-route-patch/atlas/data/', import.meta.url);
const read = name => JSON.parse(fs.readFileSync(new URL(name, root), 'utf8'));
const data = read('anatomical-observations-pilot-v1.json');
const anatomy = read('anatomy-registry-v1.json');
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const unique = (items, label) => assert.equal(new Set(items.map(x => x.id)).size, items.length, 'Duplicate ' + label);
assert.equal(data.schemaVersion, 1);
assert.equal(data.status, 'source-checked-pending-independent-review');
assert.ok(nonempty(data.scope));
assert.ok(data.sources.length > 0 && data.observations.length > 0);
unique(data.sources, 'source ID');
unique(data.observations, 'observation ID');
for (const source of data.sources) {
  assert.ok(nonempty(source.id) && nonempty(source.authors));
  assert.match(source.doi, /^10\.\d{4,9}\/\S+$/);
  assert.equal(source.url, 'https://doi.org/' + source.doi);
  assert.match(source.pmid, /^\d+$/);
  assert.ok(Number.isInteger(source.year) && source.year > 1900);
  assert.equal(source.license, 'CC-BY-4.0');
}
const sources = new Set(data.sources.map(s => s.id));
const structures = new Set(anatomy.structures.map(s => s.id));
for (const row of data.observations) {
  assert.ok(sources.has(row.sourceId), row.id + ': unknown source');
  assert.ok(structures.has(row.structureId), row.id + ': unknown structure');
  for (const field of ['id','trait','tissue','stage','method','locator','limitation']) assert.ok(nonempty(row[field]), row.id + ': ' + field);
  assert.ok(Array.isArray(row.genotypes) && row.genotypes.length > 0 && row.genotypes.every(nonempty));
  assert.ok(row.sampleSize === null || (Number.isInteger(row.sampleSize) && row.sampleSize > 0));
  if (row.statistic === 'reported-range') {
    assert.equal(row.unit, 'um');
    assert.ok(Number.isFinite(row.min) && Number.isFinite(row.max) && row.min >= 0 && row.max >= row.min);
    assert.ok(!('value' in row));
  } else if (row.statistic === 'reported-count') {
    assert.equal(row.unit, '1');
    assert.ok(Number.isInteger(row.value) && row.value >= 0);
    assert.ok(!('min' in row) && !('max' in row));
  } else if (row.statistic === 'reported-mean-sd') {
    assert.ok(['mm','um','1'].includes(row.unit), row.id + ': unsupported unit');
    assert.ok(Number.isFinite(row.value) && row.value >= 0);
    assert.ok(Number.isFinite(row.sd) && row.sd >= 0);
    assert.ok(Number.isInteger(row.sampleSize) && row.sampleSize > 1);
    assert.ok(nonempty(row.sampleUnit));
    assert.ok(!('min' in row) && !('max' in row));
  } else assert.fail('Unknown statistic: ' + row.statistic);
}
console.log('Plant Atlas anatomical observations pilot: PASS');
