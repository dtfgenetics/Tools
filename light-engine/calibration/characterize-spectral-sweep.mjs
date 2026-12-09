import fs from 'node:fs';
import {characterizeSpectralSweep} from './narrowband-response.mjs';
try{
 if(process.argv.length!==3)throw Error('Usage: node characterize-spectral-sweep.mjs corpus.json');
 const fd=fs.openSync(process.argv[2],'r');let raw;
 try{const stat=fs.fstatSync(fd);if(!stat.isFile()||stat.size>16_000_000)throw Error('Expected a regular JSON file <=16 MB');const buffer=Buffer.alloc(stat.size+1);let n=0;while(n<buffer.length){const k=fs.readSync(fd,buffer,n,buffer.length-n,null);if(k===0)break;n+=k;}if(n!==stat.size)throw Error('File size changed');raw=buffer.subarray(0,n);}finally{fs.closeSync(fd);}
 const result=characterizeSpectralSweep(JSON.parse(raw.toString('utf8')));
 if(!result)throw Error('Rejected incomplete or incompatible narrowband evidence');
 console.log(JSON.stringify(result,null,2));if(!result.repeatabilityPassed)process.exitCode=2;
}catch(e){console.error(e.message);process.exitCode=1;}
