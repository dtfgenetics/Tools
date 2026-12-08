import fs from 'node:fs';
import {characterizeGainSweep} from './gain-sweep.mjs';
try {
 if(process.argv.length!==3)throw Error('Usage: node characterize-gain.mjs manifest.json');
 const result=characterizeGainSweep(JSON.parse(fs.readFileSync(process.argv[2],'utf8')));
 if(!result)throw Error('Gain sweep rejected: check reference stability, timestamps, fixed exposure, physical setup, and replicate completeness.');
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
