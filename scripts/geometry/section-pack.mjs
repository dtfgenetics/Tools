import {buildSectionMesh} from './cross-section.mjs';
import {compressGeometry} from './mesh-optimization.mjs';
import {buildRegionIndex} from './region-index.mjs';
import {createAnnotationRegion} from '../../site/public-route-patch/atlas/anatomy-explorer/annotation-region.mjs';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const exporter=fileURLToPath(new URL('./export-section-glb.py',import.meta.url));
// Normalized 2D schematic coordinates; Z is a dimensionless layer coordinate.
export function prepareSections(input){
 if(input?.schemaVersion!==1||input?.kind!=='conceptual-section'||!Array.isArray(input.sections)||!input.sections.length||input.sections.length>64)throw new TypeError('invalid conceptual section document');
 const ids=new Set();
 const sections=input.sections.map(s=>{
  if(typeof s?.id!=='string'||!/^[a-z][a-z0-9-]{0,63}$/.test(s.id)||ids.has(s.id)||typeof s.label!=='string'||!s.label.trim()||s.label.length>200||!Number.isFinite(s.z)||Math.abs(s.z)>100)throw new TypeError('invalid or duplicate section');
  ids.add(s.id);
  const region=createAnnotationRegion(s.rings),mesh=buildSectionMesh(s.rings,{z:s.z});
  const positions=new Float32Array(mesh.vertices.flat()),indices=new Uint32Array(mesh.faces.flat());
  // Verify area after float32 conversion (the actual GLB representation).
  let area=0;
  for(let i=0;i<indices.length;i+=3){
   const [a,b,c]=indices.subarray(i,i+3);const ax=positions[a*3],ay=positions[a*3+1],bx=positions[b*3],by=positions[b*3+1],cx=positions[c*3],cy=positions[c*3+1];
   const twice=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
   if(!(twice>0))throw new RangeError('degenerate or reversed float32 triangle');area+=twice/2;
  }
  if(Math.abs(area-region.normalizedArea)>Math.max(1e-8,region.normalizedArea*1e-5))throw new RangeError('float32 area mismatch');
  const bounds={id:s.id,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
  for(let i=0;i<positions.length;i++) {const j=i%3;bounds.min[j]=Math.min(bounds.min[j],positions[i]);bounds.max[j]=Math.max(bounds.max[j],positions[i]);}
  return {id:s.id,label:s.label,positions,indices,bounds,area};
 });
 return {sections,index:buildRegionIndex(sections.map(s=>s.bounds))};
}
export async function buildSectionPack(input,outputDir){
 const {sections,index}=prepareSections(input);
 const manifest={schemaVersion:1,kind:'conceptual-section',units:'dimensionless',note:'Schematic geometry, not a measured specimen or calibrated micrograph.',sections:[]};
 const out=resolve(outputDir);await mkdir(out); // Must be a new directory; never overwrite existing assets.
 try{
  for(const s of sections){
   const compressed=await compressGeometry(s.positions,s.indices);
   const file=s.id+'.glb';
   const result=spawnSync('python3',[exporter,join(out,file)],{input:JSON.stringify({positions:Array.from(s.positions),indices:Array.from(s.indices)}),encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
   if(result.error||result.status!==0)throw new Error('GLB export failed: '+(result.error?.message||result.stderr));
   const midpoint=s.bounds.min.map((v,i)=>(v+s.bounds.max[i])/2);
   if(!index.queryPoint(midpoint).includes(s.id))throw new Error('spatial bounds check failed');
   manifest.sections.push({id:s.id,label:s.label,file,vertices:s.positions.length/3,triangles:s.indices.length/3,bounds:{min:s.bounds.min,max:s.bounds.max},normalizedArea:s.area,geometryBytes:compressed.rawBytes,meshoptEncodedBytes:compressed.encodedBytes,losslessRoundTrip:true});
  }
  await writeFile(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  return manifest;
 }catch(error){await rm(out,{recursive:true,force:true});throw error;}
}
