import fs from 'node:fs';
import {compareExposureSeries} from './radiometry.mjs';
try{
 const [a,b]=process.argv.slice(2).map(p=>JSON.parse(fs.readFileSync(p,'utf8')));
 const result=compareExposureSeries(a,b);
 if(!result)throw Error('Capture series invalid, unstable, clipped, mismatched, or missing dynamic black metadata.');
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
