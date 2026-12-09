import fs from 'node:fs';
import {nativeSpatialCapture} from './native-spatial-bridge.mjs';
try{
 if(process.argv.length!==4)throw Error('Usage: node native-spatial-cli.mjs native.json lab.json');
 const read=path=>{const fd=fs.openSync(path,'r');try{const s=fs.fstatSync(fd);if(!s.isFile()||s.size>1000000)throw Error('Invalid file size or type');const b=Buffer.alloc(s.size+1);let n=0;while(n<b.length){const k=fs.readSync(fd,b,n,b.length-n,null);if(!k)break;n+=k;}if(n!==s.size)throw Error('File size changed');return JSON.parse(b.subarray(0,n).toString('utf8'));}finally{fs.closeSync(fd);}};
 const result=nativeSpatialCapture(read(process.argv[2]),read(process.argv[3]));if(!result)throw Error('Incompatible native evidence or missing lab context');
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
