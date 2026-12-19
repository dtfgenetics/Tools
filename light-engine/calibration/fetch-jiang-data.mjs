import { parseJiang, source } from './jiang-ingest.mjs';
import { pathToFileURL } from 'node:url';

export async function fetchOriginal(fetcher=fetch) {
  const response = await fetcher(source.url,{
    signal:AbortSignal.timeout(30000),redirect:'error'
  });
  if (!response.ok || !response.body)
    throw new Error('Source unavailable: HTTP '+response.status+
      '. Original bytes not verified; do not enable the source.');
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
  return parseJiang(Buffer.concat(chunks));
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const records=await fetchOriginal();
  console.log(JSON.stringify({count:records.length,sha256:records[0].source.sha256,
    source,absolutePPFDEnabled:false,redistributionApproved:false},null,2));
}
