import fs from 'node:fs';
import {analyzeBleSpectrum} from './analyze-spectrum.mjs';
try{
 if(process.argv.length!==3)throw Error('Usage: node report.mjs spectrum.json');
 const bytes=fs.readFileSync(process.argv[2]);if(bytes.length>1000000)throw Error('Oversized spectrum');
 const result=analyzeBleSpectrum(JSON.parse(bytes));if(!result)throw Error('Invalid BLE spectrum');
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
