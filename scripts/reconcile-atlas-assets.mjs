import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const families={'ATLAS-REF':4,ANA:12,MIC:16,DEV:12,PHY:14,DIA:16};
const slots=Object.entries(families).flatMap(([prefix,count])=>Array.from({length:count},(_,i)=>prefix+'-'+String(i+1).padStart(3,'0')));
const dirs=process.argv.slice(2).length?process.argv.slice(2):['site/public-route-patch/atlas','assets'];
const files=new Map(),missingDirectories=[];
const ext=new Set(['.png','.jpg','.jpeg','.webp','.svg','.avif','.tif','.tiff']);
function walk(dir){
 if(!fs.existsSync(dir)){missingDirectories.push(dir);return;}
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
 const p=path.join(dir,e.name);
 if(e.isDirectory())walk(p);
 else if(e.isFile()&&ext.has(path.extname(p).toLowerCase())){
 const real=fs.realpathSync(p);
 if(!files.has(real))files.set(real,{path:real,sha256:crypto.createHash('sha256').update(fs.readFileSync(real)).digest('hex')});
 }
 }
}
for(const d of dirs)walk(path.resolve(root,d));
const aliases={
 'ATLAS-REF-001':['ATLAS-REF-WHOLE-PLANT-V01.png','THC-ENC-001_VIS-01_Whole_Plant_Atlas_v3.1.0.jpg'],
 'ATLAS-REF-002':['ATLAS-REF-LEAF-ANATOMY-V01.png','THC-C007_Infographic_Leaf_Anatomy_Gas_Exchange.png'],
 'ATLAS-REF-003':['ATLAS-REF-ROOT-ARCH-V01.png','THC-C005_Infographic_Root_Anatomy_and_Forensics.png'],
 'ATLAS-REF-004':['ATLAS-REF-FLOWER-TRICHOME-V01.png','THC-ENC-001_VIS-05_Reproductive_Structures_v3.0.0.jpg','THC-ENC-001_VIS-07_Trichomes_on_Cannabis_Surfaces_v3.0.0.jpg']
};
const records=slots.map(id=>{
 const candidates=[...files.values()].filter(f=>{
 const name=path.basename(f.path).toUpperCase();
 return new RegExp('^'+id+'(?:[_.-]|$)').test(name)||(aliases[id]??[]).some(a=>a.toUpperCase()===name);
 });
 return {id,status:candidates.length?'candidate_pending_review':'unmatched_in_scanned_roots',candidates};
});
const hashes=new Map();
for(const f of files.values()){const group=hashes.get(f.sha256)??[];group.push(f.path);hashes.set(f.sha256,group);}
console.log(JSON.stringify({scannedFiles:files.size,scannedRoots:dirs,missingDirectories,scope:'local files only; no approval or scientific equivalence inferred',definedIllustrationSlots:slots.length,existingGalleryCount:6,textureMapTarget:26,reserveSlots:6,records,duplicateContent:[...hashes.entries()].filter(([,p])=>p.length>1).map(([sha256,paths])=>({sha256,paths}))},null,2));
