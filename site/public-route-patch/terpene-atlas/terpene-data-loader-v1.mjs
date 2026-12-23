// Isolate dataset failures; a rejected optional resource never discards successful responses.
export async function loadAtlasDatasets(specs,request){
  const entries=Object.entries(specs);
  const results=await Promise.allSettled(entries.map(async ([key,spec])=>{
    const value=await request(spec.path);
    if(!value||typeof value!=='object'||Array.isArray(value)||!spec.valid(value))throw new Error('Invalid '+key+' dataset');
    return value;
  }));
  const data={},failures={};
  results.forEach((result,i)=>{const key=entries[i][0];if(result.status==='fulfilled')data[key]=result.value;else failures[key]=String(result.reason?.message||result.reason||'Unavailable');});
  return {data,failures};
}

export function createStudyProfileLoader(manifest,requestBytes,{maxCached=8,digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')}={}){
 if(!Number.isSafeInteger(maxCached)||maxCached<1||maxCached>64||manifest?.schemaVersion!==1||!Array.isArray(manifest.partitions)||!manifest.sampleIndex||!manifest.cultivarIndex)throw Error('Invalid study manifest');
 const metadata=new Map(),cache=new Map(),pending=new Map();
 for(const p of manifest.partitions){if(!/^p-\d{4,}$/.test(p.id)||metadata.has(p.id)||!Number.isSafeInteger(p.count)||p.count<1||!/^[a-f0-9]{64}$/.test(p.sha256))throw Error('Invalid partition metadata');metadata.set(p.id,p);}
 async function load(id){
  if(cache.has(id)){const value=cache.get(id);cache.delete(id);cache.set(id,value);return value;}
  if(pending.has(id))return pending.get(id);
  const meta=metadata.get(id);if(!meta)throw Error('Unknown partition');
  const promise=(async()=>{const bytes=await requestBytes(id+'.json');if(await digest(bytes)!==meta.sha256)throw Error('Partition checksum mismatch');const payload=JSON.parse(new TextDecoder().decode(bytes));if(payload.schemaVersion!==1||payload.partitionId!==id||!Array.isArray(payload.profiles)||payload.profiles.length!==meta.count)throw Error('Invalid partition payload');const profiles=new Map();for(const p of payload.profiles){if(typeof p.sampleId!=='string'||profiles.has(p.sampleId)||!Object.hasOwn(manifest.sampleIndex,p.sampleId)||manifest.sampleIndex[p.sampleId]!==id)throw Error('Invalid sample index');profiles.set(p.sampleId,p);}cache.set(id,profiles);while(cache.size>maxCached)cache.delete(cache.keys().next().value);return profiles;})();
  pending.set(id,promise);try{return await promise;}finally{pending.delete(id);}
 }
 return {async getProfile(sampleId){if(!Object.hasOwn(manifest.sampleIndex,sampleId))throw Error('Unknown sample');const profiles=await load(manifest.sampleIndex[sampleId]);if(!profiles.has(sampleId))throw Error('Sample missing from partition');return profiles.get(sampleId);},listCultivars(query='',limit=50){if(!Number.isSafeInteger(limit)||limit<1||limit>1000)throw Error('Invalid limit');const needle=String(query).trim().toLowerCase();return Object.entries(manifest.cultivarIndex).filter(([name])=>name.includes(needle)).slice(0,limit).map(([name,ids])=>({name,sampleCount:ids.length,sampleIds:[...ids]}));}};
}
