import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {getApprovedVisuals} from '../site/public-route-patch/atlas/atlas-visual-assets-v1.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const assets=path.join(root,'site/public-route-patch/atlas/assets');
const report=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
assert.equal(report.records.length,74);
assert.equal(new Set(report.records.map(r=>r.id)).size,74);
assert.equal(report.textureMapTarget,26);
assert.equal(report.existingGalleryCount,6);
assert.equal(report.reserveSlots,6);
for(const r of report.records){
 assert.ok(Array.isArray(r.candidates));
 for(const c of r.candidates){
 const bytes=fs.readFileSync(c.path);
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),c.sha256);
 }
}
const manifest=JSON.parse(fs.readFileSync(path.join(assets,'atlas-visual-manifest-v1.json'),'utf8'));
const approved=getApprovedVisuals(manifest);
for(const s of manifest.slots){
 if(s.enabled===true||s.approvalStatus==='approved'){
 assert.ok(approved.includes(s),'Invalid approval: '+s.slotId);
 assert.equal(s.structureMappingStatus,'verified');
 const bytes=fs.readFileSync(path.join(assets,s.fileName));
 const ext=path.extname(s.fileName);
 const valid=ext==='.png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):ext==='.jpg'?bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217:ext==='.webp'?bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP':false;
 assert.ok(valid,'Invalid image signature: '+s.fileName);
 assert.match(s.sha256??'',/^[a-f0-9]{64}$/);
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),s.sha256);
 }
}
console.log(JSON.stringify({approvedVerified:approved.length,illustrationSlots:74,textureMapTarget:26,textureCoverage:'not_verified',imageDecode:'not_verified',scientificReview:'not_verified'}));
