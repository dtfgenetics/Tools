import {readFile} from 'node:fs/promises';
import {buildSectionPack} from './section-pack.mjs';
if(process.argv.length!==4){console.error('usage: node scripts/geometry/build-section-pack.mjs INPUT.json NEW_OUTPUT_DIRECTORY');process.exitCode=2;}
else{try{const input=JSON.parse(await readFile(process.argv[2],'utf8'));const result=await buildSectionPack(input,process.argv[3]);console.log(JSON.stringify(result,null,2));}catch(e){console.error(e.message);process.exitCode=1;}}
