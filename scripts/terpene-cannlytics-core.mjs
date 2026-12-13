// Original THC adapter to documented Cannlytics LabResult/ResultDetail fields.
// Upstream dataset: https://huggingface.co/datasets/cannlytics/cannabis_results (CC BY 4.0).
// Candidates are for manual review only, not canonical or verified sample records.
import {createHash} from 'node:crypto';
import {validateProfile} from '../site/public-route-patch/terpene-atlas/terpene-profile-v1.mjs';
const str=v=>typeof v==='string'?v.trim():'';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const hash=v=>createHash('sha256').update(v).digest('hex');
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const units=new Set(['ppm','mg/g','ug/g','µg/g','μg/g','mg/kg','%','percent-w-w','relative-area-percent','mg-g']);
const tags=new Map([['nd','not-detected'],['not detected','not-detected'],['<lod','below-LOD'],['<loq','below-LOQ'],['nt','not-tested'],['not tested','not-tested']]);
export const sourceURL='https://huggingface.co/datasets/cannlytics/cannabis_results';
export function convertCannlyticsRecord(row,revision){
  const reject=reason=>({status:'rejected',reason});
  if(!obj(row)||!str(revision))return reject('invalid-record-or-revision');
  const upstreamId=str(row.sample_id)||str(row.sample_hash)||str(row.pdf_hash);
  if(!upstreamId)return reject('missing-stable-source-id');
  const matrix=str(row.product_type),method=str(row.terpenes_method);
  if(!matrix||!method)return reject('missing-matrix-or-method');
  let results=row.results;
  if(typeof results==='string'){try{results=JSON.parse(results)}catch{return reject('unparseable-results-json')}}
  if(!Array.isArray(results))return reject('missing-results-array');
  const terp=results.filter(r=>obj(r)&&['terpenes','terpene'].includes(str(r.analysis).toLowerCase()));
  if(!terp.length)return reject('no-explicit-terpene-results');
  if(terp.length>500)return reject('excessive-analyte-count');
  const group=new Map();
  for(const r of terp){
    const label=str(r.name)||str(r.key),unit=str(r.units);
    if(/^(total[_ -]?terpenes?|terpenes?[_ -]?total)$/i.test(label)||/^(total[_ -]?terpenes?|terpenes?[_ -]?total)$/i.test(str(r.key)))continue;
    if(!label||label.length>150||!units.has(unit.toLowerCase()))return reject('missing-label-or-unsupported-unit');
    const item={reportedName:label};
    if(str(r.key))item.sourceAnalyteKey=str(r.key);
    const raw=r.value,statusTag=tags.get(str(r.status).toLowerCase()),valueTag=tags.get(str(raw).toLowerCase());
    if(valueTag&&statusTag&&valueTag!==statusTag)return reject('conflicting-qualifiers');
    if(finite(raw)){item.value=raw;if(statusTag)return reject('conflicting-value-and-qualifier');}
    else if(valueTag)item.qualifier=valueTag;
    else if((raw===null||raw===undefined)&&statusTag)item.qualifier=statusTag;
    else return reject('ambiguous-or-invalid-measurement');
    for(const key of ['lod','loq'])if(r[key]!==undefined&&r[key]!==null){if(!finite(r[key]))return reject('invalid-detection-limit');item[key]=r[key];}
    const list=group.get(unit)||[];list.push(item);group.set(unit,list);
  }
  if(!group.size)return reject('no-individual-analytes');
  const sourceKey=hash(upstreamId);
  const candidates=[];
  for(const [unit,measurements] of group){
    const profile={sampleId:'cannlytics-'+hash(JSON.stringify([sourceKey,unit])).slice(0,40),displayName:str(row.strain_name)||'Unlabeled sample',source:{dataset:'Cannlytics Cannabis Results',url:sourceURL,license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',revision:str(revision),sourceRecordHash:sourceKey,changes:'Selected explicitly labeled terpene results; grouped original units; excluded non-analytical metadata.'},matrix,method,unit,measurements};
    // No inferred method, dry-weight basis, cultivar or stereochemistry. No raw COA, addresses, names of labs/producers or contact details.
    if(str(row.terpenes_basis))profile.basis=str(row.terpenes_basis);
    if(str(row.strain_name))profile.cultivarName=str(row.strain_name);
    const errors=validateProfile(profile);
    if(errors.length)return reject('atlas-profile-validation-failed');
    candidates.push(profile);
  }
  return {status:'review',candidates};
}
export function ingestCannlyticsRows(rows,revision){
  const byId=new Map(),conflicts=new Set(),counts={input:0,rejected:0,duplicate:0,conflict:0},reasons={};
  for(const row of rows){counts.input++;const r=convertCannlyticsRecord(row,revision);
    if(r.status!=='review'){counts.rejected++;reasons[r.reason]=(reasons[r.reason]||0)+1;continue;}
    for(const p of r.candidates){if(conflicts.has(p.sampleId)){counts.conflict++;continue;}
      const old=byId.get(p.sampleId);if(!old){byId.set(p.sampleId,p);continue;}
      if(JSON.stringify(old)===JSON.stringify(p)){counts.duplicate++;continue;}
      byId.delete(p.sampleId);conflicts.add(p.sampleId);counts.conflict++;
    }
  }
  return {schemaVersion:1,status:'review-only',source:sourceURL,revision,counts:{...counts,candidates:byId.size},reasons,candidates:[...byId.values()].sort((a,b)=>a.sampleId.localeCompare(b.sampleId))};
}
