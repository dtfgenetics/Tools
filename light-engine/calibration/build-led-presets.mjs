import fs from 'node:fs';
import {buildCieLedPresets} from './led-spectrum-profile.mjs';
try{
 if(process.argv.length!==4)throw Error('Usage: node build-led-presets.mjs CIE_illum_LEDs_1nm.csv CIE_sle_photopic.csv');
 const presets=buildCieLedPresets(fs.readFileSync(process.argv[2]),fs.readFileSync(process.argv[3]));
 if(!presets)throw Error('Official dataset checksum or shape rejected.');
 console.log(JSON.stringify(presets,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
