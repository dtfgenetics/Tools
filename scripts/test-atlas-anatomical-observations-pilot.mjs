import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../site/public-route-patch/atlas/data/', import.meta.url);
const read = name => JSON.parse(fs.readFileSync(new URL(name, root), 'utf8'));
const pilotPath = new URL('../data/atlas-review/anatomical-observations-pilot-v1.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(pilotPath, 'utf8'));
assert.equal(fs.existsSync(new URL('anatomical-observations-pilot-v1.json',root)),false,'Pending pilot must not reside in public route assets');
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

import { buildObservationReviewIndex } from './atlas-observation-review-index.mjs';
const index=buildObservationReviewIndex(data,anatomy);
assert.equal(index.total,data.observations.length);
for (const structure of anatomy.structures) {
  const expected=data.observations.filter(o=>o.structureId===structure.id);
  const review=index.forReview(structure.id);
  assert.equal(review.records.length,expected.length);
  assert.equal(review.status,expected.length?'pending-review':'no-pilot-records');
  for (const record of review.records) {
    assert.equal(record.reviewStatus,'pending-independent-review');
    assert.equal(record.publicationEligible,false);
    assert.equal(record.source.id,record.observation.sourceId);
    assert.ok(record.display.length>0);
  }
  assert.deepEqual(index.forPublic(structure.id),{status:'no-authorized-release',records:[]});
}
assert.deepEqual(index.forReview('invalid-structure'),{status:'unknown-structure',records:[]});
assert.deepEqual(index.forPublic('invalid-structure'),{status:'unknown-structure',records:[]});
const sample=data.observations[0];
const view=index.forReview(sample.structureId);
view.records[0].publicationEligible=true;
view.records[0].observation.trait='changed';
assert.equal(index.forReview(sample.structureId).records[0].publicationEligible,false);
assert.equal(index.forReview(sample.structureId).records[0].observation.trait,sample.trait);
assert.equal(index.forReview('trichome-gland-head').records[0].display,'40–110 µm (reported range)');
function rejectChange(change,pattern) {
  const copy=structuredClone(data);
  change(copy);
  assert.throws(()=>buildObservationReviewIndex(copy,anatomy),pattern);
}
rejectChange(d=>{d.status='approved';},/Unsupported review dataset/);
rejectChange(d=>{d.observations[0].approved=true;},/Embedded review metadata/);
rejectChange(d=>{d.observations[0].sourceId='missing';},/Unknown source or structure/);
rejectChange(d=>{d.observations[0].structureId='missing';},/Unknown source or structure/);
rejectChange(d=>{d.observations[0].max=-1;},/Invalid measurement/);
rejectChange(d=>{d.observations.push(structuredClone(d.observations[0]));},/duplicate observation ID/);
rejectChange(d=>{d.sources[0].url='https://example.com';},/Invalid source/);
console.log('Plant Atlas offline review index: PASS');

import {observationReviewDigest,evaluateObservationReview} from './atlas-observation-review-contract.mjs';
const observationId=data.observations[0].id;
const digest=observationReviewDigest(data,anatomy,observationId);
assert.match(digest,/^[a-f0-9]{64}$/);
// Synthetic fixture only, never an actual scientific approval.
const fixture={schemaVersion:1,observationId,recordDigest:digest,reviewerId:'test-reviewer',reviewedAt:'2026-01-01T00:00:00Z',decision:'approved',notes:'Synthetic regression fixture'};
const decision=evaluateObservationReview(data,anatomy,observationId,fixture);
assert.equal(decision.structurallyEligible,true);
assert.equal(decision.publicationEligible,false);
assert.equal(decision.reviewerAuthenticated,false);
for(const mutate of [
 d=>{d.observations[0].max+=1;},
 d=>{d.observations[0].method+=' altered';},
 d=>{d.sources[0].authors+=' altered';},
 d=>{d.scope+=' altered';}
]){
 const changed=structuredClone(data);mutate(changed);
 assert.equal(evaluateObservationReview(changed,anatomy,observationId,fixture).structurallyEligible,false);
}
for(const changes of [{decision:'rejected'},{reviewedAt:'2026-02-30T00:00:00Z'},{recordDigest:'0'.repeat(64)},{reviewerId:''},{publicationEligible:true}]){
 const result=evaluateObservationReview(data,anatomy,observationId,{...fixture,...changes});
 assert.equal(result.structurallyEligible,false);
 assert.equal(result.publicationEligible,false);
}
const reordered=Object.fromEntries(Object.entries(data).reverse());
assert.equal(observationReviewDigest(reordered,anatomy,observationId),digest);
console.log('Plant Atlas content-bound review contract: PASS');

import {generateKeyPairSync,sign} from 'node:crypto';
import {reviewSigningPayload,preflightObservationRelease} from './atlas-observation-release-contract.mjs';
const keys=generateKeyPairSync('ed25519');
const registry=new Map([[fixture.reviewerId,{active:true,scope:'atlas-anatomical-observations',publicKey:keys.publicKey.export({type:'spki',format:'pem'})}]]);
const envelope={review:fixture,signature:sign(null,reviewSigningPayload(fixture),keys.privateKey).toString('base64')};
const preflight=preflightObservationRelease(data,anatomy,[envelope],registry);
assert.equal(preflight.eligible,true);
assert.equal(preflight.publicationEnabled,false);
assert.match(preflight.manifestDigest,/^[a-f0-9]{64}$/);
for(const [reviews,trust] of [
 [[],registry],[[envelope],new Map()],[[envelope,envelope],registry],
 [[{...envelope,review:{...fixture,notes:'tampered'}}],registry],
 [[{...envelope,signature:Buffer.alloc(64).toString('base64')}],registry],
 [[envelope],new Map([[fixture.reviewerId,{...registry.get(fixture.reviewerId),active:false}]])],
 [[envelope],new Map([[fixture.reviewerId,{...registry.get(fixture.reviewerId),scope:'unrelated'}]])]
]){
 const result=preflightObservationRelease(data,anatomy,reviews,trust);
 assert.equal(result.eligible,false);
 assert.equal(result.publicationEnabled,false);
 assert.deepEqual(result.entries,[]);
}
console.log('Plant Atlas signed release preflight: PASS');

import {buildObservationReleaseCandidate,verifyObservationReleaseCandidate} from './atlas-observation-release-contract.mjs';
const release=buildObservationReleaseCandidate(data,anatomy,[envelope],registry);
assert.equal(release.publicationEnabled,false);
assert.deepEqual(release.errors,[]);
assert.equal(release.candidate.payload.observations.length,1);
assert.equal(release.candidate.payload.observations[0].id,observationId);
assert.equal(release.candidate.payload.sources.length,1);
assert.equal(release.candidate.payload.sources[0].id,data.observations[0].sourceId);
assert.match(release.candidate.manifest.payloadDigest,/^[a-f0-9]{64}$/);
assert.match(release.candidate.manifestDigest,/^[a-f0-9]{64}$/);
assert.equal(verifyObservationReleaseCandidate(release.candidate,data,anatomy,[envelope],registry),true);
assert.equal(verifyObservationReleaseCandidate(release.candidate,data,anatomy,[envelope],new Map()),false);
const alteredCandidate=structuredClone(release.candidate);
alteredCandidate.payload.observations[0].max+=1;
assert.equal(verifyObservationReleaseCandidate(alteredCandidate,data,anatomy,[envelope],registry),false);
assert.equal(buildObservationReleaseCandidate(data,anatomy,[],registry).candidate,null);
const changedData=structuredClone(data);
changedData.observations[0].max+=1;
assert.equal(buildObservationReleaseCandidate(changedData,anatomy,[envelope],registry).candidate,null);
assert.deepEqual(buildObservationReleaseCandidate(data,anatomy,[envelope],registry),release);
console.log('Plant Atlas release candidate contract: PASS');

const statusSource=fs.readFileSync(new URL('../site/public-route-patch/atlas/atlas-observation-status-v1.js',import.meta.url),'utf8');
const {bindObservationStatus}=await import('data:text/javascript;base64,'+Buffer.from(statusSource).toString('base64'));
const events=new EventTarget(),target={textContent:''};
const unbind=bindObservationStatus(target,events);
const select=id=>events.dispatchEvent(Object.assign(new Event('plant-atlas:selection'),{detail:{id}}));
assert.match(target.textContent,/Select an anatomical structure/);
select('leaf-module');
assert.match(target.textContent,/No authorized anatomical observation release/);
assert.match(target.textContent,/does not mean scientific research is absent/);
select('trichome-gland-head');
assert.match(target.textContent,/No authorized/);
select('whole');
assert.match(target.textContent,/Select an anatomical structure/);
select(null);
assert.match(target.textContent,/Select an anatomical structure/);
unbind();
select('leaf-module');
assert.match(target.textContent,/Select an anatomical structure/);
assert.doesNotThrow(()=>bindObservationStatus(null,events)());
const page=fs.readFileSync(new URL('../site/public-route-patch/atlas/index.html',import.meta.url),'utf8');
assert.match(page,/data-observation-status role="status"/);
assert.ok(page.indexOf('src="/atlas/atlas-observation-status-v1.js"')>=0);
assert.ok(page.indexOf('src="/atlas/atlas-observation-status-v1.js"')<page.indexOf('src="/atlas/atlas-3d-bootstrap.js'));
assert.ok(!statusSource.includes('fetch('),'Status adapter must not request unpublished data');
console.log('Plant Atlas observation status integration: PASS');
