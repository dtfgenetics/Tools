import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readRelative,compareSpectra,gaussian} from './response.mjs';
const manifest=JSON.parse(readFileSync(new URL('./upstream.json',import.meta.url),'utf8'));
const datasets={};
for(const [path,sha] of Object.entries(manifest.gitBlobs)){
 const bytes=readFileSync(new URL('./'+path,import.meta.url));
 if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==sha)throw Error("Upstream blob mismatch: "+path);
 if(path.endsWith('.json'))datasets[path]=JSON.parse(bytes.toString('utf8'));
}
const tungsten=readRelative(datasets['vendor/data/illuminant/iso7589_stutung_380_780_5.json'],['power']).map(v=>v[0]);
const sources={flat:Array(81).fill(1),studioTungsten:tungsten,syntheticBlue450:gaussian(450),syntheticGreen530:gaussian(530),syntheticRed660:gaussian(660)};
const cameras=Object.entries(datasets).filter(([p])=>p.includes('/camera/')).map(([p,d])=>({camera:d.header.manufacturer+' '+d.header.model,source:p,results:compareSpectra(readRelative(d,['R','G','B']),sources)}));
console.log(JSON.stringify({status:"conditional-relative-response-simulation",upstreamRevision:manifest.revision,assumption:"linear relative energy response, equal modeled 400–700 nm photon integrals, no diffuser",cameras,physicalDeviceValidated:false,phoneProfilePermitted:false},null,2));
