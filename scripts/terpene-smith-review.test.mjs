import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parseStudyCsv,auditStudyCsv,verifyStudyBlob,buildStudyProfiles,partitionStudyProfiles,writeStudyBundle,summarizeStudyProfiles} from './terpene-smith-review.mjs';
const fixture="u_id,strain_slug,product_category,has_terps,tot_ocimene,camphene,g_terpinene,tot_nerolidol_ct,humulene,caryophyllene,limonene,linalool,myrcene,bisabolol,b_pinene,a_terpinene,terpinolene,a_pinene\n1,\"name, test\",FLOWER,TRUE,0,,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25\n1,\"name, test\",FLOWER,TRUE,0,,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25\n2,,FLOWER,FALSE,0,,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25\n3,,FLOWER,TRUE,-1,,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25,0.25\n";
const r=auditStudyCsv(fixture);
test('eligible row',()=>assert.equal(r.counts.eligible,1));
test('duplicate ID',()=>assert.equal(r.counts.duplicateIds,1));
test('unmeasured row excluded',()=>assert.equal(r.counts.excluded,1));
test('invalid measurement',()=>assert.equal(r.counts.invalid,1));
test('zero preserved',()=>assert.equal(r.counts.zeroValues,1));
test('missing distinct from zero',()=>assert.equal(r.counts.missingValues,1));
test('combined groups preserved',()=>assert.equal(r.counts.combinedMeasurements,2));
test('quoted name',()=>assert.equal(r.candidateRows[0].reportedCultivarLabel,'name, test'));
test('CSV escapes',()=>assert.equal(parseStudyCsv('"a""b",c\r\n1,2')[0][0],'a"b'));
test('wrong source rejected',()=>assert.equal(verifyStudyBlob(Buffer.from(fixture)),false));

test('conflicting source ID quarantines both rows',()=>{const [header,row]=fixture.trimEnd().split('\n');const conflict=row.replace('0.25','0.5');const out=auditStudyCsv(header+'\n'+row+'\n'+conflict+'\n');assert.equal(out.counts.eligible,0);assert.equal(out.counts.conflictingIds,1);assert.equal(out.counts.conflictingRows,2);});
test('conflict also blocks an excluded variant',()=>{const [header,row]=fixture.trimEnd().split('\n');const out=auditStudyCsv(header+'\n'+row+'\n'+row.replace('FLOWER,TRUE','FLOWER,FALSE')+'\n');assert.equal(out.counts.eligible,0);assert.equal(out.counts.conflictingRows,2);});

test('standard source retains laboratory and region and accepts title-case boolean',()=>{const [header,row]=fixture.trimEnd().split('\n');const out=auditStudyCsv(header+',lab_id,region\n'+row.replace('FLOWER,TRUE','FLOWER,True')+',lab0,AK\n');assert.equal(out.counts.eligible,1);assert.equal(out.candidateRows[0].laboratory,'lab0');assert.equal(out.candidateRows[0].region,'AK');});
test('anonymous source does not invent laboratory metadata',()=>{assert.equal(r.candidateRows[0].laboratory,null);assert.equal(r.candidateRows[0].region,null);});

test('review preserves selected source provenance',()=>{const source={path:'fixture.csv',gitBlobSha1:'fixture'};assert.deepEqual(auditStudyCsv(fixture,source).source,source);});
test('blob verification uses selected source digest',()=>{const bytes=Buffer.from(fixture);const digest=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');assert.equal(verifyStudyBlob(bytes,{gitBlobSha1:digest}),true);assert.equal(verifyStudyBlob(Buffer.concat([bytes,Buffer.from('x')]),{gitBlobSha1:digest}),false);});

test('profile conversion preserves uncertainty and combined analytes',()=>{const [profile]=buildStudyProfiles(r);assert.equal(profile.sampleId,'smith-2022-1');assert.equal(profile.method,'not reported per sample');assert.equal(profile.basis,undefined);assert.equal(profile.measurements[0].reportedName,'combined ocimene');assert.equal(profile.measurements[0].value,0);assert.equal(profile.measurements[0].compoundId,undefined);assert.equal(profile.measurements.some(m=>m.sourceColumn==='camphene'),false);});
test('profile conversion rejects duplicate source identifiers',()=>assert.throws(()=>buildStudyProfiles({...r,candidateRows:[r.candidateRows[0],r.candidateRows[0]]}),/duplicate/));

test('partitions are deterministic and indexed by exact sample',()=>{const [a]=buildStudyProfiles(r);const b={...a,sampleId:'smith-2022-2',cultivarName:null};const out=partitionStudyProfiles([b,a],1);assert.deepEqual(out,partitionStudyProfiles([a,b],1));assert.equal(out.sampleIndex[a.sampleId],'p-0000');assert.equal(out.sampleIndex[b.sampleId],'p-0001');assert.equal(Object.keys(out.cultivarIndex).length,1);for(const p of out.partitions){assert.equal(createHash('sha256').update(p.content).digest('hex'),p.sha256);assert.equal(JSON.parse(p.content).profiles.length,p.count);}});
test('partitioning rejects duplicate IDs and invalid sizes',()=>{const profiles=buildStudyProfiles(r);assert.throws(()=>partitionStudyProfiles([...profiles,...profiles]),/duplicate/);assert.throws(()=>partitionStudyProfiles(profiles,0),/size/);});

import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('bundle writes exact partition bytes and refuses overwrite',()=>{const root=mkdtempSync(join(tmpdir(),'smith-test-'));try{const target=join(root,'bundle');const bundle=partitionStudyProfiles(buildStudyProfiles(r));writeStudyBundle(bundle,target,r.source);const manifest=JSON.parse(readFileSync(join(target,'manifest.json'),'utf8'));assert.equal(manifest.status,'review-only');assert.equal(manifest.totalProfiles,1);for(const p of manifest.partitions){assert.equal(createHash('sha256').update(readFileSync(join(target,p.id+'.json'))).digest('hex'),p.sha256);}assert.throws(()=>writeStudyBundle(bundle,target,r.source),/exists/);const bad=join(root,'bad');bundle.partitions[0].content+='x';assert.throws(()=>writeStudyBundle(bundle,bad,r.source),/integrity/);assert.equal(existsSync(bad),false);}finally{rmSync(root,{recursive:true,force:true});}});

import {createStudyProfileLoader} from '../site/public-route-patch/terpene-atlas/terpene-data-loader-v1.mjs';
test('browser loader verifies bytes, deduplicates requests and retries failures',async()=>{const [a]=buildStudyProfiles(r);const bundle=partitionStudyProfiles([a]);const {content,...meta}=bundle.partitions[0];const manifest={...bundle,partitions:[meta]};let calls=0;const loader=createStudyProfileLoader(manifest,async()=>{calls++;return new TextEncoder().encode(calls===1?content+'x':content);},{digest:async bytes=>createHash('sha256').update(bytes).digest('hex')});await assert.rejects(loader.getProfile(a.sampleId),/checksum/);const [x,y]=await Promise.all([loader.getProfile(a.sampleId),loader.getProfile(a.sampleId)]);assert.deepEqual(x,a);assert.deepEqual(y,a);assert.equal(calls,2);assert.equal(loader.listCultivars('NAME')[0].sampleCount,1);await assert.rejects(loader.getProfile('unknown'),/Unknown sample/);});
test('browser loader evicts least recently used partition',async()=>{const [a]=buildStudyProfiles(r);const b={...a,sampleId:'smith-2022-2'};const bundle=partitionStudyProfiles([a,b],1);let calls=0;const loader=createStudyProfileLoader(bundle,async path=>{calls++;return new TextEncoder().encode(bundle.partitions.find(p=>p.id+'.json'===path).content);},{maxCached:1,digest:async bytes=>createHash('sha256').update(bytes).digest('hex')});await loader.getProfile(a.sampleId);await loader.getProfile(b.sampleId);await loader.getProfile(a.sampleId);assert.equal(calls,3);});

import {compareStudySamples} from '../site/public-route-patch/terpene-atlas/terpene-profile-v1.mjs';
test('descriptive study comparison preserves missing and combined measurements',()=>{const [a]=buildStudyProfiles(r);const b={...a,sampleId:'smith-2022-2',measurements:a.measurements.slice(1)};const result=compareStudySamples(a,b);assert.equal(result.standardizedComparison,false);assert.equal(result.rows[0].left.value,0);assert.equal(result.rows[0].right,null);assert.equal(result.rows[0].column,'tot_ocimene');assert.throws(()=>compareStudySamples(a,{...b,unit:'ppm'}),/differs/);assert.throws(()=>compareStudySamples(a,{...b,source:{...b.source,gitBlobSha1:'different'}}),/differs/);});

test('cultivar statistics distinguish zero, missing and quantified coverage',()=>{const [a]=buildStudyProfiles(r);const b={...a,sampleId:'smith-2022-2',measurements:a.measurements.map(m=>m.sourceColumn==='tot_ocimene'?{...m,value:2}:m)};const c={...a,sampleId:'smith-2022-3',measurements:a.measurements.slice(1)};const [summary]=summarizeStudyProfiles([a,b,c]);const row=summary.analytes.find(m=>m.column==='tot_ocimene');assert.equal(row.median,1);assert.equal(row.q1,.5);assert.equal(row.q3,1.5);assert.equal(row.missing,1);assert.equal(row.coverage,2/3);assert.equal(summary.analytes.find(m=>m.column==='camphene').median,null);assert.throws(()=>summarizeStudyProfiles([a,{...b,unit:'ppm'}]),/Mixed/);});
