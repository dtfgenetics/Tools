import fs from 'node:fs';
import {buildRegistryEntry} from './profile-registry.mjs';
try {
 if(process.argv.length!==3)throw Error('Usage: node build-profile.mjs corpus.json');
 const entry=buildRegistryEntry(JSON.parse(fs.readFileSync(process.argv[2],'utf8')));
 if(!entry)throw Error('Corpus rejected: verify full-array fixed settings, fit and holdout separation, references and setup.');
 console.log(JSON.stringify(entry,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
