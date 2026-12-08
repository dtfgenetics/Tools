import fs from 'node:fs/promises';
import path from 'node:path';
import {CIE_TABLES,CIE_BASE,loadOfficialTable} from './spectral-reference.mjs';
try{
 if(process.argv.length!==3)throw Error('Usage: node fetch-cie-data.mjs output-directory');
 const directory=path.resolve(process.argv[2]);const verified=[];
 for(const [kind,spec] of Object.entries(CIE_TABLES)){
  const response=await fetch(CIE_BASE+spec.file,{redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('CIE download failed: '+response.status);
  const reader=response.body.getReader();let total=0;const chunks=[];
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>200000){await reader.cancel();throw Error('Oversized dataset');}chunks.push(value);}
  const bytes=Buffer.concat(chunks);
  if(!loadOfficialTable(kind,bytes))throw Error('Official CIE checksum or table shape mismatch: '+spec.file);
  verified.push([spec.file,bytes]);
 }
 await fs.mkdir(directory,{recursive:true});
 for(const [file,bytes] of verified)await fs.writeFile(path.join(directory,file),bytes,{flag:'wx'});
 await fs.writeFile(path.join(directory,'ATTRIBUTION.txt'),'CIE 2019, spectral luminous efficiency for photopic vision (DOI 10.25039/CIE.DS.dktna2s3) and colour-matching functions of CIE 1931 standard colorimetric observer (DOI 10.25039/CIE.DS.xvudnb9b). International Commission on Illumination (CIE), Vienna, AT. Unmodified data, CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/\n',{flag:'wx'});
 console.log('Verified official CIE files saved with attribution.');
}catch(e){console.error(e.message);process.exitCode=1;}
