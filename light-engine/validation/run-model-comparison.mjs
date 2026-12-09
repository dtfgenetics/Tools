import {readFileSync} from 'node:fs';
import {compareModels} from './compare-models.mjs';
if(process.argv.length!==3)throw Error("Usage: node run-model-comparison.mjs normalized-observations.json");
const bytes=readFileSync(process.argv[2]);if(bytes.length>10000000)throw Error("Dataset too large");
console.log(JSON.stringify(compareModels(JSON.parse(bytes.toString('utf8'))),null,2));
