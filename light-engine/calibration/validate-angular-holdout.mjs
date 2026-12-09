import {readFileSync,statSync} from 'node:fs';
import {validateAngularProfile} from './angular-holdout.mjs';
if(process.argv.length!==3)throw Error("Usage: node validate-angular-holdout.mjs evidence.json");
const path=process.argv[2],st=statSync(path);
if(!st.isFile()||st.size>2000000)throw Error("Expected bounded local JSON");
const report=validateAngularProfile(JSON.parse(readFileSync(path,'utf8')));
if(!report)throw Error("Invalid angular evidence");
console.log(JSON.stringify(report,null,2));
if(!report.screenPassed)process.exitCode=2;
