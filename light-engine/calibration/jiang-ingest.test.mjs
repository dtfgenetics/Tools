import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectJiangLayout,parseJiang,source} from './jiang-ingest.mjs';
import {fetchOriginal} from './fetch-jiang-data.mjs';

// Synthetic layout only: no claim about actual source bytes or sensor response.
const row=Array.from({length:33},(_,i)=>i===16?'1':'0.25').join(' ');
const fixture=()=>Array.from({length:28},(_,i)=>`Fixture camera ${i}\n${row}\n${row}\n${row}`).join('\n');
const bytes=s=>Buffer.from(s);
test('synthetic layout parses 28 cameras with full 400–720 nm grid',()=>{
  const result=inspectJiangLayout(bytes(fixture()));
  assert.equal(result.length,28);
  assert.equal(result[0].provenance,'UNVERIFIED_LAYOUT');
  assert.equal(result[0].wavelengthsNm.length,33);
  assert.equal(result[0].wavelengthsNm.at(-1),720);
  assert.equal(result[0].red[16],1);
  assert.equal(result[0].absoluteCalibration,undefined);
  assert.throws(()=>parseJiang(bytes(fixture())),/checksum mismatch/);
});
test('rejects unverified raw bytes, including newline conversions',()=>{
  assert.throws(()=>parseJiang(bytes('fabricated data')), /checksum mismatch/);
  assert.throws(()=>parseJiang(bytes(fixture().replaceAll('\n','\r\n'))), /checksum mismatch/);
  assert.throws(()=>parseJiang(fixture()), /Original source bytes/);
});
test('layout rejects truncated records and invalid values',()=>{
  assert.throws(()=>inspectJiangLayout(bytes(fixture().slice(0,-4))),/99 values/);
  assert.throws(()=>inspectJiangLayout(bytes(fixture().replace('0.25','-1'))),/Invalid normalized/);
  assert.throws(()=>inspectJiangLayout(bytes(fixture().replace('Fixture camera 1\n','Fixture camera 0\n'))),/Invalid camera identity/);
});
test('source is restricted and not approved for redistribution',()=>{
  assert.equal(source.license,'CC-BY-NC-SA-4.0');
  assert.equal(source.redistributionApproved,false);
});
test('HTTP 403 is a hard acquisition failure, never a successful parse',async()=>{
  await assert.rejects(fetchOriginal(async()=>new Response('Forbidden',{status:403})), /Source unavailable: HTTP 403/);
});
test('bounded download rejects oversized and inauthentic responses',async()=>{
  await assert.rejects(fetchOriginal(async()=>new Response(new Uint8Array(source.bytes+1))), /exceeds expected size/);
  await assert.rejects(fetchOriginal(async()=>new Response(fixture())), /checksum mismatch/);
});
