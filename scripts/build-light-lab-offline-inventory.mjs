import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {collectAssetInventory,ENTRY} from './light-lab-offline-inventory.mjs';
const root=new URL('../site/public-route-patch/',import.meta.url);
const inventory=await collectAssetInventory(async path=>{
 const relative=path===ENTRY?'ppfd-chart/index.html':path.slice(1);
 const bytes=await readFile(new URL(relative,root));
 return {text:bytes.toString('utf8'),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
});
console.log(JSON.stringify(inventory,null,2));
