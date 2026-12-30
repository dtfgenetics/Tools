import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonicalEvidence,portableEvidenceSha256} from './portable-evidence.mjs';

const upstream=JSON.parse(readFileSync(new URL('./fixtures/jcs-reference-vectors.json',import.meta.url),'utf8'));
assert.equal(upstream.revision,'32a48195b9b20fe67b1795e39e4509f14d860b45');
assert.equal(upstream.files.length,12);
assert.match(upstream.notice,/Copyright 2018 Anders Rundgren/);
const files=new Map();
for(const file of upstream.files){
 const bytes=Buffer.from(file.text,'utf8');
 const gitBlob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 assert.equal(gitBlob,file.gitBlobSha1,'Exact upstream blob: '+file.path);
 assert.ok(!files.has(file.path));files.set(file.path,file.text);
}
for(const name of ['arrays.json','french.json','structures.json','unicode.json','values.json','weird.json']){
 const input=JSON.parse(files.get('testdata/input/'+name));
 const expected=files.get('testdata/output/'+name);
 assert.equal(canonicalEvidence(input),expected,name);
 assert.equal(canonicalEvidence(JSON.parse(expected)),expected,name+' fixed point');
 assert.equal(portableEvidenceSha256(input),createHash('sha256').update(expected).digest('hex'));
}
assert.equal(portableEvidenceSha256({a:1,b:{z:2,a:3}}),portableEvidenceSha256({b:{a:3,z:2},a:1}));
assert.notEqual(portableEvidenceSha256([1,2]),portableEvidenceSha256([2,1]));
assert.notEqual(portableEvidenceSha256('é'),portableEvidenceSha256('e\u0301'));
assert.equal(canonicalEvidence(-0),'0');
assert.equal(canonicalEvidence(1e30),'1e+30');
assert.equal(canonicalEvidence(JSON.parse('{"__proto__":{"x":1},"10":1,"2":2}')),'{"10":1,"2":2,"__proto__":{"x":1}}');
const cycle={};cycle.self=cycle;
const sparse=Array(2),extended=[1];extended.extra=2;
const getter=Object.defineProperty({},'bad',{enumerable:true,get(){throw new Error('Getter must not execute')}});
let deep={};for(let i=0;i<70;i++)deep={next:deep};
for(const value of [NaN,Infinity,undefined,1n,Symbol(),()=>1,'\ud800','\udc00',{'\ud800':1},new Date(),{a:undefined},[undefined],sparse,extended,cycle,getter,deep]){
 assert.throws(()=>canonicalEvidence(value));
}
console.log('Portable evidence: six pinned upstream JCS vectors, exact source blob integrity, stable fingerprints and malformed evidence rejection passed.');
