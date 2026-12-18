import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const source = Object.freeze({
  doi: '10.5281/zenodo.3245883',
  url: 'https://zenodo.org/api/records/3245883/files/camspec_database.txt/content',
  license: 'CC-BY-NC-SA-4.0',
  bytes: 24473,
  md5: 'dcf7ce9ec9f2c87b87014f5cc46f8c15',
  redistributionApproved: false
});

export function parseJiang(bytes) {
  if (createHash('md5').update(bytes).digest('hex') !== source.md5)
    throw new Error('Source checksum mismatch');
  if (bytes.byteLength !== source.bytes) throw new Error('Source size mismatch');
  const lines = new TextDecoder('utf-8', {fatal:true}).decode(bytes).trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const groups = [];
  for (const line of lines) {
    if (/^[A-Za-z]/.test(line)) groups.push({name:line,values:[]});
    else {
      if (!groups.length) throw new Error('Missing camera name');
      groups.at(-1).values.push(...line.split(/\s+/).map(Number));
    }
  }
  if (groups.length !== 28) throw new Error('Expected 28 camera records');
  const names = new Set();
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  return Array.from({length:28}, (_,i)=>{
    const {name,values} = groups[i];
    if (values.length !== 99) throw new Error('Expected 99 values per camera');
    const rows = [values.slice(0,33),values.slice(33,66),values.slice(66,99)];
    if (!name || names.has(name)) throw new Error('Invalid camera identity');
    names.add(name);
    const channels = rows.map(row=>{
      const values = row;
      if(values.length !== 33 || values.some(v=>!Number.isFinite(v)||v<0||v>1.000001) || Math.abs(Math.max(...values)-1)>0.000001)
        throw new Error('Invalid normalized channel: '+name);
      return values;
    });
    return {deviceModel:name, source:{...source,sha256}, wavelengthsNm:Array.from({length:33},(_,j)=>400+10*j), red:channels[0],green:channels[1],blue:channels[2], units:'relative', normalization:'independent-channel-peak', absoluteCalibration:null, absolutePPFDEnabled:false, physicalValidation:false};
  });
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==3) throw new Error('Usage: node jiang-ingest.mjs LOCAL_SOURCE_FILE');
  const records=parseJiang(await readFile(process.argv[2]));
  // Do not export restricted numerical data by default.
  console.log(JSON.stringify({source,cameras:records.map(r=>r.deviceModel),count:records.length,sha256:records[0].source.sha256,absolutePPFDEnabled:false},null,2));
}
