import fs from 'node:fs';
import {extractFlatFrame,buildFlatField} from './flat-field.mjs';
try{
 const [mode,a,b]=process.argv.slice(2);
 const read=(path,max)=>{const fd=fs.openSync(path,'r');try{const s=fs.fstatSync(fd);if(!s.isFile()||s.size>max)throw Error('Invalid input size/type');const bytes=Buffer.alloc(s.size+1);let offset=0;while(offset<bytes.length){const n=fs.readSync(fd,bytes,offset,bytes.length-offset,null);if(!n)break;offset+=n;}if(offset!==s.size)throw Error('Input size changed');return bytes.subarray(0,offset);}finally{fs.closeSync(fd);}};
 const json=path=>JSON.parse(read(path,2_000_000).toString('utf8'));
 let result;
 if(mode==='extract'&&a&&b&&process.argv.length===5)result=extractFlatFrame(read(a,101_000_000),json(b));
 else if(mode==='fit'&&a&&!b&&process.argv.length===4)result=buildFlatField(json(a));
 else throw Error('Usage: node flat-field-cli.mjs extract frame.raw16 metadata.json | fit corpus.json');
 if(!result)throw Error('Flat-field evidence rejected');
 console.log(JSON.stringify(result,null,2));if(result.screeningPassed===false)process.exitCode=2;
}catch(e){console.error(e.message);process.exitCode=1;}
