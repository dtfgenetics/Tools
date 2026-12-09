import fs from 'node:fs';
import {analyzeExternalSpectrum} from './analyze-spectrum.mjs';
try{
 if(process.argv.length!==3)throw Error('Usage: node report.mjs external-spectrum.json');
 const raw=fs.readFileSync(process.argv[2]);if(raw.length>1000000)throw Error('Spectrum JSON exceeds 1 MB');
 const result=analyzeExternalSpectrum(JSON.parse(raw));if(!result)throw Error('Invalid external spectrum');
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
