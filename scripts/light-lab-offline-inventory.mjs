// Static dependency inventory for the owned Light Lab route.
// Not a JavaScript/HTML parser; supported literal patterns are intentionally bounded.
// A service worker must not be activated on the strength of this inventory alone.
export const ENTRY='/ppfd-chart/';
export const VENDOR_LEAVES=Object.freeze([
 '/assets/vendor/papaparse-5.7.0.min.js',
 '/assets/vendor/uplot-1.6.32.min.js',
 '/assets/vendor/uplot-1.6.32.min.css'
]);
const resourceRel=new Set(['stylesheet','modulepreload','preload','icon','manifest','apple-touch-icon']);
const attrs=tag=>Object.fromEntries([...tag.matchAll(/\b([a-z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]]));
export function resolveOwnedAsset(from,spec){
 if(typeof spec!=='string'||!spec.trim())throw Error('Empty asset reference in '+from);
 let value=spec.trim();
 // These reviewed modules use content-versioned URLs after production cache
 // mismatches. Resolve only this exact query form to the owned file bytes.
 const versioned=value.match(/^(\/assets\/(?:(?:thc-light-lab-reading-v1|thc-light-lab-device-policy-v1|thc-light-lab-optical-v1|thc-light-lab-calibration-ui-v1|thc-light-lab-math-v1|thc-native-light-import-v1)\.mjs|thc-light-lab-native-ambient-v1\.js))\?v=[a-f0-9]{16}$/);
 if(versioned)value=versioned[1];
 // Versioned relative imports are limited to the two reviewed calibration edges.
 const nested=value.match(/^(\.\/thc-light-lab-(?:calibration-session|browser-calibration)-v1\.mjs)\?v=[a-f0-9]{16}$/);
 if(nested&&(
  (from==='/assets/thc-light-lab-calibration-ui-v1.mjs'&&nested[1]==='./thc-light-lab-calibration-session-v1.mjs')||
  (from==='/assets/thc-light-lab-calibration-session-v1.mjs'&&nested[1]==='./thc-light-lab-browser-calibration-v1.mjs')
 ))value=nested[1];
 if(value.startsWith('#')||value.startsWith('data:'))return null;
 if(!/^(?:\/(?!\/)|\.\/|\.\.\/)/.test(value)||/[?%#\\\s]/.test(value))
  throw Error('Unreviewed asset reference '+value+' in '+from);
 const parts=(value.startsWith('/')?value:from.slice(0,from.lastIndexOf('/')+1)+value).split('/');
 const out=[];
 for(const part of parts){if(!part||part==='.')continue;if(part==='..'){if(!out.length)throw Error('Asset path escapes root');out.pop()}else out.push(part)}
 const resolved='/'+out.join('/');
 if(!/^\/assets\/[A-Za-z0-9_.\/-]+$/.test(resolved)||resolved.endsWith('/'))throw Error('Asset outside owned prefix: '+resolved);
 return resolved;
}
function moduleRefs(text){
 const refs=[];
 // Match import declarations, re-exports and literal dynamic imports in the
 // repository's module style. Review all nonliteral dynamic imports separately.
 for(const m of text.matchAll(/\b(?:import|export)\s+(?:[\w*$,{} \t\r\n]+?\s+from\s*)?['"]([^'"\r\n]+)['"]/g))refs.push(m[1]);
 for(const m of text.matchAll(/\bimport\s*\(\s*(['"])([^'"\r\n]+)\1\s*\)/g))refs.push(m[2]);
 return refs;
}
function cssRefs(text){
 const css=text.replace(/\/\*[\s\S]*?\*\//g,'');
 const refs=[];
 for(const m of css.matchAll(/\burl\(\s*(?:"([^"]+)"|'([^']+)'|([^)\s]+))\s*\)/gi))refs.push(m[1]??m[2]??m[3]);
 for(const m of css.matchAll(/@import\s+(?:"([^"]+)"|'([^']+)')/gi))refs.push(m[1]??m[2]);
 return refs;
}
function rawLiteralAssetReferences(path,text){
 if(typeof text!=='string')throw Error('Expected text: '+path);
 let refs=[];
 if(path===ENTRY||path.endsWith('.html')){
  const html=text.replace(/<!--[\s\S]*?-->/g,'');
  for(const m of html.matchAll(/<(script|link|img|source|video|audio)\b[^>]*>/gi)){
   const tag=m[1].toLowerCase(),a=attrs(m[0]);
   if(tag==='link'){if((a.rel||'').split(/\s+/).some(r=>resourceRel.has(r.toLowerCase()))&&a.href)refs.push(a.href)}
   else if(a.src)refs.push(a.src);
   if(a.poster)refs.push(a.poster);
   if(a.srcset)throw Error('srcset requires explicit offline review: '+path);
  }
  for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
   const a=attrs(m[1]);if(!a.src&&a.type==='module')refs.push(...moduleRefs(m[2]));
  }
  for(const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi))refs.push(...cssRefs(m[1]));
 }else if(path.endsWith('.mjs')||path.endsWith('.js'))refs=moduleRefs(text);
 else if(path.endsWith('.css'))refs=cssRefs(text);
 return [...new Set(refs)].sort();
}
export function literalAssetRequests(path,text){
 return rawLiteralAssetReferences(path,text).map(spec=>{
  const owned=resolveOwnedAsset(path,spec);
  if(!owned)return null;
  const query=spec.trim().match(/\?v=([a-f0-9]{16})$/)?.[1];
  return {spec,owned,request:owned+(query?'?v='+query:'')};
 }).filter(Boolean);
}
export function literalAssetReferences(path,text){
 return [...new Set(literalAssetRequests(path,text).map(x=>x.owned))].sort();
}
export async function collectAssetInventory(read,{entry=ENTRY,vendorLeaves=VENDOR_LEAVES}={}){
 const queue=[entry],visited=new Set(),records=[];
 for(let i=0;i<queue.length;i++){
  const path=queue[i];if(visited.has(path))continue;
  visited.add(path);if(visited.size>256)throw Error('Asset graph exceeds review limit');
  const asset=await read(path);
  if(!asset||typeof asset.text!=='string'||!Number.isSafeInteger(asset.bytes)||asset.bytes<=0||
     typeof asset.sha256!=='string'||!/^[0-9a-f]{64}$/.test(asset.sha256))throw Error('Unreadable asset: '+path);
  const opaque=vendorLeaves.includes(path);
  const refs=opaque?[]:literalAssetReferences(path,asset.text);
  records.push({path,bytes:asset.bytes,sha256:asset.sha256,dependencies:refs,opaqueVendor:opaque});
  for(const ref of refs)if(!visited.has(ref))queue.push(ref);
 }
 return {schema:'thc-light-lab-offline-inventory@1',entry,assets:records.sort((a,b)=>a.path.localeCompare(b.path)),totalBytes:records.reduce((n,r)=>n+r.bytes,0),
  limitations:['Literal static resource references only; dynamic URLs and nonliteral imports require review.','Pinned vendor bundles are opaque leaves; their runtime behavior requires offline browser verification.','No authenticated telemetry, other site routes or service worker activation.']};
}
