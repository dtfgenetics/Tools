import {readFileSync} from 'node:fs';
import {benchmark} from './benchmark.mjs';
if(process.argv.length!==3)throw Error("Usage: node run-benchmark.mjs normalized-observations.json");
const path=process.argv[2];
const bytes=readFileSync(path);
if(bytes.length>10_000_000)throw Error("Normalized data too large");
const result=benchmark(JSON.parse(bytes.toString('utf8')));
console.log(JSON.stringify(result,null,2));
