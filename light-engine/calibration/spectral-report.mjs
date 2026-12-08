import fs from 'node:fs';
import {computeSpectralCct} from './planckian-cct.mjs';
import {computeCiePhotometry} from './spectral-reference.mjs';
try{
 if(process.argv.length!==5)throw Error('Usage: node spectral-report.mjs spectrum.json CIE_sle_photopic.csv CIE_xyz_1931_2deg.csv');
 const [, , input,p,x]=process.argv;
 const result=computeCiePhotometry(JSON.parse(fs.readFileSync(input,'utf8')),fs.readFileSync(p),fs.readFileSync(x));
 if(!result)throw Error('Rejected spectrum or CIE tables: check units, full coverage, reference provenance and official checksums.');
 console.log(JSON.stringify({...result,colorTemperature:computeSpectralCct(result,fs.readFileSync(x))},null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
