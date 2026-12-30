import fs from 'node:fs';
import {autoEvaluateRegistryCapture} from './profile-registry.mjs';

// Offline handoff for native diagnostic capture exports. No network or camera
// permission is needed; all calibration evidence stays on this computer.
try {
 if(process.argv.length!==4)throw Error('Usage: node auto-capture-cli.mjs catalog.json capture.json');
 const read=path=>JSON.parse(fs.readFileSync(path,'utf8').replace(/^\uFEFF/,''));
 const catalog=read(process.argv[2]),measurement=read(process.argv[3]);
 const result=autoEvaluateRegistryCapture(catalog,measurement.setup,measurement.capture);
 console.log(JSON.stringify(result,null,2));
 if(result.value===null)process.exitCode=2;
}catch(error){console.error(error.message);process.exitCode=1;}
