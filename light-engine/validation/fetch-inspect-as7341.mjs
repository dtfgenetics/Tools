import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {inspectSweep} from './inspect-as7341.mjs';
import {sweepResponse,compareUnits} from './as7341-transfer.mjs';
const source=JSON.parse(readFileSync(new URL('./source-manifest.json',import.meta.url),'utf8')).sources.find(s=>s.id==='hka-as7341');
const results=[],units=[];
for(const spec of source.files){
 const response=await fetch(spec.url,{signal:AbortSignal.timeout(30000),redirect:'error'});
 if(!response.ok||!response.body)throw Error("Source unavailable: "+spec.name);
 const reader=response.body.getReader(),chunks=[];
 let size=0;
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  size+=value.byteLength;if(size>spec.bytes){await reader.cancel();throw Error("Source exceeds pinned size")}
  chunks.push(Buffer.from(value));
 }
 const bytes=Buffer.concat(chunks);
 const hash=createHash('sha1').update("blob "+bytes.length+"\0").update(bytes).digest('hex');
 if(bytes.length!==spec.bytes||hash!==spec.gitBlobSha1)throw Error("Source identity mismatch: "+spec.name);
 const csv=bytes.toString('utf8');
 results.push({file:spec.name,gitBlobSha1:hash,...inspectSweep(csv,spec.expectedRows)});
 units.push({id:spec.name,response:sweepResponse(csv,spec.expectedRows)});
}
console.log(JSON.stringify({sourceId:source.id,revision:source.revision,status:"source-integrity-diagnostics-not-calibration",results,transfer:compareUnits(units)},null,2));
