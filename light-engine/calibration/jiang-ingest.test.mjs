import test from 'node:test';
import assert from 'node:assert/strict';
import {parseJiang,source} from './jiang-ingest.mjs';
test('rejects unverified source bytes',()=>{
  assert.throws(()=>parseJiang(Buffer.from('fabricated data')), /checksum mismatch/);
});
test('source is restricted and not approved for redistribution',()=>{
  assert.equal(source.license,'CC-BY-NC-SA-4.0');
  assert.equal(source.redistributionApproved,false);
});
