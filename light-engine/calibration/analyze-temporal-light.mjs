import fs from 'node:fs';
import {analyzeTemporalLight} from './temporal-light.mjs';
try{
 if(process.argv.length!==3)throw Error('Usage: node analyze-temporal-light.mjs raw-series.json');
 const report=analyzeTemporalLight(JSON.parse(fs.readFileSync(process.argv[2],'utf8')));
 if(!report)throw Error('Invalid or insufficient fixed-exposure RAW diagnostic series');
 console.log(JSON.stringify(report,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
