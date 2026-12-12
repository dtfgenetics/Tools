#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {identityPlan,propertyUrl} from './terpene-identity-core.mjs';

const args=process.argv.slice(2);
if(args.length!==2||!['--offline','--fetch'].includes(args[0]))throw Error('Usage: node scripts/terpene-identity-ingest.mjs --offline|--fetch <output-directory>');
const mode=args[0],out=resolve(args[1]);
const catalog=JSON.parse(await readFile(new URL('../site/public-route-patch/terpene-atlas/data/terpene-catalog-v1.json',import.meta.url),'utf8'));
const cids=[...new Set(catalog.compounds.map(x=>x.pubchemCid).filter(x=>Number.isSafeInteger(x)&&x>0))].sort((a,b)=>a-b);
const batches=[];for(let i=0;i<cids.length;i+=20)batches.push(cids.slice(i,i+20));
await mkdir(out,{recursive:true});
const cache=resolve(out,'pubchem-properties.json');
let authority;
if(mode==='--offline'){
  authority=JSON.parse(await readFile(cache,'utf8'));
}else{
  const properties=[];
  for(const batch of batches){
    let payload;
    for(let attempt=0;attempt<4;attempt++){
      await delay(500*2**attempt);
      const response=await fetch(propertyUrl(batch),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(30000),redirect:'error'});
      if(response.ok){payload=await response.json();break;}
      if(![429,500,502,503,504].includes(response.status))throw Error('PubChem HTTP '+response.status);
      if(attempt===3)throw Error('PubChem unavailable; existing cache left unchanged');
      const retryAfter=Number(response.headers.get('retry-after'));
      if(Number.isFinite(retryAfter)&&retryAfter>0){if(retryAfter>120)throw Error('PubChem requested longer retry; stop acquisition');await delay(retryAfter*1000);}
    }
    const rows=payload?.PropertyTable?.Properties;
    if(!Array.isArray(rows)||rows.some(x=>!batch.includes(x.CID)))throw Error('Unexpected PubChem response');
    properties.push(...rows);
  }
  authority={source:'PubChem PUG REST',retrievedAt:new Date().toISOString(),properties};
  await writeFile(cache,JSON.stringify(authority,null,2)+'\n');
}
if(authority.source!=='PubChem PUG REST'||!Array.isArray(authority.properties)||!Number.isFinite(Date.parse(authority.retrievedAt)))throw Error('Invalid cached authority metadata');
const records=identityPlan(catalog.compounds,authority.properties);
const report={schemaVersion:1,retrievedAt:authority.retrievedAt,policy:'Review candidates only. RDKit validation and explicit review required before publication. No catalog writes.',counts:{total:records.length,ready:records.filter(x=>x.status==='candidate-ready').length,review:records.filter(x=>x.status==='review-required').length},records};
await writeFile(resolve(out,'identity-candidates.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report.counts));
