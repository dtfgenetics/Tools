import fs from 'node:fs';
import {compareMeasuredSurveys} from './survey-comparison.mjs';
try {
 if(process.argv.length!==5)throw Error('Usage: node compare-surveys.mjs before.json after.json confirmation.json');
 const [before,after,confirmation]=process.argv.slice(2).map(p=>JSON.parse(fs.readFileSync(p,'utf8')));
 const result=compareMeasuredSurveys(before,after,confirmation);
 if(!result)throw Error('Incompatible or incomplete evidence: check measurement basis, fixed setup, distinct sequential surveys and confirmed point alignment.');
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
