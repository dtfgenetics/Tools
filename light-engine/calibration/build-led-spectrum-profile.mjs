import fs from 'node:fs';
import {buildLedSpectrumProfile} from './led-spectrum-profile.mjs';
try{
 if(process.argv.length!==4)throw Error('Usage: node build-led-spectrum-profile.mjs spectrum.json CIE_sle_photopic.csv');
 const profile=buildLedSpectrumProfile(JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,'')),fs.readFileSync(process.argv[3]));
 if(!profile)throw Error('Rejected: provide source attribution, complete 360–830 nm SPD with <=5 nm gaps, and official CIE photopic bytes.');
 console.log(JSON.stringify(profile,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
