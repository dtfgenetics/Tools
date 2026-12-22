import assert from 'node:assert/strict';
import {resolveOwnedAsset,literalAssetReferences,collectAssetInventory,ENTRY} from './light-lab-offline-inventory.mjs';

let checks=0;
const equal=(actual,expected)=>{assert.deepEqual(actual,expected);checks++};
const throws=fn=>{assert.throws(fn);checks++};
const rejects=async fn=>{await assert.rejects(fn);checks++};

equal(resolveOwnedAsset('/assets/a/b.mjs','../c.mjs'),'/assets/c.mjs');
equal(resolveOwnedAsset(ENTRY,'/assets/a.mjs'),'/assets/a.mjs');
equal(resolveOwnedAsset(ENTRY,'/assets/thc-light-lab-reading-v1.mjs?v=0123456789abcdef'),'/assets/thc-light-lab-reading-v1.mjs');
equal(resolveOwnedAsset(ENTRY,'/assets/thc-light-lab-device-policy-v1.mjs?v=0123456789abcdef'),'/assets/thc-light-lab-device-policy-v1.mjs');
for(const suffix of ['bad','0123456789abcdef&x=1','0123456789abcdef#x'])throws(()=>resolveOwnedAsset(ENTRY,'/assets/thc-light-lab-device-policy-v1.mjs?v='+suffix));
equal(resolveOwnedAsset(ENTRY,'/assets/thc-light-lab-optical-v1.mjs?v=0123456789abcdef'),'/assets/thc-light-lab-optical-v1.mjs');
for(const suffix of ['bad','0123456789abcdef&x=1','0123456789abcdef#x'])throws(()=>resolveOwnedAsset(ENTRY,'/assets/thc-light-lab-optical-v1.mjs?v='+suffix));
equal(resolveOwnedAsset(ENTRY,'/assets/thc-light-lab-math-v1.mjs?v=0123456789abcdef'),'/assets/thc-light-lab-math-v1.mjs');
for(const suffix of ['bad','0123456789abcdef&x=1','0123456789abcdef#x'])throws(()=>resolveOwnedAsset(ENTRY,'/assets/thc-light-lab-math-v1.mjs?v='+suffix));
equal(resolveOwnedAsset(ENTRY,'/assets/thc-native-light-import-v1.mjs?v=0123456789abcdef'),'/assets/thc-native-light-import-v1.mjs');
equal(resolveOwnedAsset(ENTRY,'/assets/thc-light-lab-native-ambient-v1.js?v=0123456789abcdef'),'/assets/thc-light-lab-native-ambient-v1.js');
for(const value of ['/assets/a.mjs?v=0123456789abcdef','/assets/thc-light-lab-reading-v1.mjs?v=0123456789abcdef&x=1','/assets/thc-light-lab-reading-v1.mjs?v=bad','/assets/thc-light-lab-reading-v1.mjs?v=0123456789abcdef#x'])throws(()=>resolveOwnedAsset(ENTRY,value));
equal(resolveOwnedAsset('/assets/a.css','#icon'),null);
equal(resolveOwnedAsset('/assets/a.css','data:image/png;base64,AA'),null);
for(const value of ['https://example.com/a.js','//example.com/a.js','package','/wp-admin/a.js','../../outside.js','/assets/a.js?x=1','/assets/%2e%2e/a.js','/assets/a\\b.js'])throws(()=>resolveOwnedAsset('/assets/a.mjs',value));
const ui='/assets/thc-light-lab-calibration-ui-v1.mjs';
const session='/assets/thc-light-lab-calibration-session-v1.mjs';
const engine='/assets/thc-light-lab-browser-calibration-v1.mjs';
const tag='?v=0123456789abcdef';
const relative=path=>path.replace('/assets/','./')+tag;
equal(resolveOwnedAsset(ENTRY,ui+tag),ui);
equal(resolveOwnedAsset(ui,relative(session)),session);
equal(resolveOwnedAsset(session,relative(engine)),engine);
throws(()=>resolveOwnedAsset(ui,relative(engine)));
throws(()=>resolveOwnedAsset(ENTRY,relative(session)));
throws(()=>resolveOwnedAsset(session,relative(engine)+'&fake=1'));
const html='<link rel="canonical" href="https://example.com/ppfd-chart/"><link rel="stylesheet" href="/assets/a.css"><script type="module">import {x} from "/assets/main.mjs";</script><script src="/assets/vendor.js"></script><a href="/assets/not-a-dependency.js">link</a><!-- <img src="/assets/comment.png"> -->';
equal(literalAssetReferences(ENTRY,html),['/assets/a.css','/assets/main.mjs','/assets/vendor.js']);
equal(literalAssetReferences('/assets/main.mjs',"import {\n x\n} from './lib.mjs';\nexport * from './extra.mjs';\nimport('./lazy.mjs');"),['/assets/extra.mjs','/assets/lazy.mjs','/assets/lib.mjs']);
equal(literalAssetReferences('/assets/a.css','/* url(nope) */ @import "./theme.css"; .x {background:url("./img.png")} .y {mask:url(#x)}'),['/assets/img.png','/assets/theme.css']);
throws(()=>literalAssetReferences(ENTRY,'<img srcset="/assets/a.png 1x">'));
const fixtures={
 [ENTRY]:html,
 '/assets/a.css':'@import "./theme.css";',
 '/assets/theme.css':'.x {}',
 '/assets/main.mjs':"import './lib.mjs';",
 '/assets/lib.mjs':"import './main.mjs';",
 '/assets/vendor.js':'import("unreviewed");'
};
const read=async path=>{
 if(!(path in fixtures))throw Error('missing '+path);
 return {text:fixtures[path],bytes:fixtures[path].length,sha256:'a'.repeat(64)};
};
const inventory=await collectAssetInventory(read,{vendorLeaves:['/assets/vendor.js']});
equal(inventory.assets.length,6);
equal(inventory.assets.find(a=>a.path==='/assets/vendor.js').opaqueVendor,true);
equal(inventory.assets.find(a=>a.path==='/assets/lib.mjs').dependencies,['/assets/main.mjs']);
equal(inventory.totalBytes,Object.values(fixtures).reduce((a,b)=>a+b.length,0));
await rejects(()=>collectAssetInventory(async path=>path===ENTRY?{text:'<script src="/assets/missing.js"></script>',bytes:42,sha256:'a'.repeat(64)}:null));
await rejects(()=>collectAssetInventory(async()=>({text:'x',bytes:1,sha256:'bad'})));
console.log(checks+' offline asset inventory assertions passed');
