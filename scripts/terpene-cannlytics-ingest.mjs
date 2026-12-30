#!/usr/bin/env node
// Offline adapter. Never writes into the canonical web dataset.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {ingestCannlyticsRows} from './terpene-cannlytics-core.mjs';
const [input,revision,output]=process.argv.slice(2);
if(!input||!revision||!output)throw Error('Usage: node scripts/terpene-cannlytics-ingest.mjs INPUT.jsonl SOURCE_REVISION NEW_REVIEW_DIRECTORY');
if(!/^[a-zA-Z0-9._-]{1,128}$/.test(revision))throw Error('Use a pinned source revision or release identifier');
const destination=path.resolve(output);
const canonical=path.resolve('site/public-route-patch');
if(destination===canonical||destination.startsWith(canonical+path.sep))throw Error('Review output must not be placed in the public route');
if(fs.existsSync(destination))throw Error('Review directory must not exist');
const size=fs.statSync(input).size;
if(size>50*1024*1024)throw Error('Input exceeds 50 MB; split into bounded batches');
const raw=fs.readFileSync(input,'utf8');
const rows=raw.split(/\r?\n/).filter(x=>x.trim()).map((line,i)=>{try{return JSON.parse(line)}catch{throw Error('Invalid JSONL record '+(i+1))}});
const report=ingestCannlyticsRows(rows,revision);
report.inputSha256=createHash('sha256').update(raw).digest('hex');
fs.mkdirSync(destination,{recursive:false});
fs.writeFileSync(path.join(destination,'review.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,inputSha256:report.inputSha256,counts:report.counts,reasons:report.reasons},null,2));
