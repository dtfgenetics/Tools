import fs from 'node:fs';
import {analyzeSeries} from './raw-series.mjs';
try {
 const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const result=analyzeSeries(data);
 if(!result)throw Error('Invalid or inconsistent RAW series; collect at least two matching Bayer frames.');
 console.log(JSON.stringify(result,null,2));
} catch(e) { console.error(e.message); process.exitCode=1; }
