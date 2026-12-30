import {createHash} from 'node:crypto';
import {ENTRY,VENDOR_LEAVES,literalAssetRequests} from './light-lab-offline-inventory.mjs';

// Derive the exact browser request URLs from committed source, including
// nested versioned imports. Unversioned dependencies are also checked byte for
// byte; HTTP 200, a valid MIME type, or one matching module is not enough.
export function buildLightLabReleaseChecks(read){
 const queue=[ENTRY], seen=new Set(), assets=new Map(), bytesByPath=new Map();
 const get=path=>{if(!bytesByPath.has(path)){
  const bytes=read(path);
  if(!(bytes instanceof Uint8Array)||!bytes.length)throw new Error('Missing Light Lab dependency '+path);
  bytesByPath.set(path,Buffer.from(bytes));
 }return bytesByPath.get(path)};
 let entrySpecs=[];
 for(let i=0;i<queue.length;i++){
  const path=queue[i];if(seen.has(path))continue;seen.add(path);
  if(seen.size>256)throw new Error('Light Lab dependency limit exceeded');
  if(VENDOR_LEAVES.includes(path))continue;
  const requests=literalAssetRequests(path,get(path).toString('utf8'));
  if(path===ENTRY)entrySpecs=requests.map(x=>x.spec);
  for(const {owned,request} of requests){
   const exactBytes=get(owned);
   const version=request.split('?v=')[1];
   if(version&&createHash('sha256').update(exactBytes).digest('hex').slice(0,16)!==version)throw new Error('Stale Light Lab content version: '+request);
   assets.set(request,{path:request,markers:[],exactBytes});
   if(!seen.has(owned))queue.push(owned);
  }
 }
 return {entrySpecs,assets:[...assets.values()].sort((a,b)=>a.path.localeCompare(b.path))};
}
