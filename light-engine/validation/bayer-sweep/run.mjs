import {readFileSync,statSync} from 'node:fs';
import {analyzeSweep} from './analyze.mjs';
if(process.argv.length!==3)throw Error("Usage: node run.mjs sweep-input.json");
const path=process.argv[2];
if(!statSync(path).isFile()||statSync(path).size>2000000)throw Error("Expected bounded local JSON file");
console.log(JSON.stringify(analyzeSweep(JSON.parse(readFileSync(path,'utf8'))),null,2));
