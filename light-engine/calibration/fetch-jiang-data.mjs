import { parseJiang, source } from './jiang-ingest.mjs';
const response = await fetch(source.url,{signal:AbortSignal.timeout(30000),redirect:'error'});
if (!response.ok || !response.body) throw new Error('Download failed: '+response.status);
const reader=response.body.getReader();
const chunks=[];
let size=0;
try {
  while(true){
    const {done,value}=await reader.read();
    if(done) break;
    size+=value.byteLength;
    if(size>source.bytes) throw new Error('Source exceeds expected size');
    chunks.push(Buffer.from(value));
  }
} finally { await reader.cancel(); }
const records=parseJiang(Buffer.concat(chunks));
console.log(JSON.stringify({count:records.length,sha256:records[0].source.sha256,source,absolutePPFDEnabled:false},null,2));
