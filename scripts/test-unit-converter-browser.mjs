import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import path from 'node:path';

const root=path.resolve('site/public-route-patch');
const fixture=String.raw`<script>
window.addEventListener('load',()=>setTimeout(async()=>{
 const errors=[];
 const $=id=>document.getElementById(id);
 const input=(id,value)=>{const node=$(id);node.value=value;node.dispatchEvent(new Event('input',{bubbles:true}))};
 const near=(actual,expected,tolerance,label)=>{if(!Number.isFinite(+actual)||Math.abs(+actual-expected)>tolerance)errors.push(label+': expected '+expected+', got '+actual)};
 try{
  const snapshotIds=['c','f','liters','gallons','cm','inch','sqm','sqft','grams','ounces','ms','us','ucfm','um3h'];
  if(snapshotIds.some(id=>$(id).value!==''))errors.push('Converter must open without example readings');
  const example=[...document.querySelectorAll('details')].find(item=>item.querySelector('summary')?.textContent==='Try an example');
  const actions=$('saveUnitSnapshot').closest('details');
  if(!example||!actions||actions.open)errors.push('Missing optional example or collapsed save and export');
  if(example)example.open=true;
  if(snapshotIds.some(id=>$(id).value!==''))errors.push('Example must not populate editable inputs');
  $('saveUnitSnapshot').click();
  if(THC.load('thc-unit-converter-snapshots-v2',[]).length)errors.push('Empty form cannot save');
  input('liters','0');
  $('saveUnitSnapshot').click();
  const actual=THC.load('thc-unit-converter-snapshots-v2',[])[0];
  if(actual?.liters!==0||actual?.gallons!==0||Object.hasOwn(actual||{},'c'))errors.push('Save only the entered pair; preserve a genuine zero');
  window.confirm=()=>true;
  const legacy={at:'2026-10-10T00:00:00.000Z',c:25,f:77,liters:10,gallons:2.64,cm:100,inch:39.37,sqm:1,sqft:10.76,grams:1000,ounces:35.27,ms:1.8,us:1800,cfm:100,m3h:169.9};
  for(const [version,record] of [[1,legacy],[2,{schemaVersion:2,at:legacy.at,c:0}]]){
   const transfer=new DataTransfer();
   transfer.items.add(new File([JSON.stringify({schema:'thc-unit-converter-snapshots',version,records:[record]})],'snapshot.json',{type:'application/json'}));
   $('restoreUnit').files=transfer.files;
   $('restoreUnit').dispatchEvent(new Event('change',{bubbles:true}));
   await new Promise(resolve=>setTimeout(resolve,200));
   const saved=THC.load('thc-unit-converter-snapshots-v2',[])[0];
   if(saved?.c!==record.c||saved?.f!==(version===1?77:32)||!$('unitActionStatus')?.textContent.includes('restored'))errors.push('Cannot restore JSON version '+version);
  }
  input('liters','');
  input('c','25');near($('f').value,77,1e-8,'Celsius -> Fahrenheit');
  input('liters','10');near($('gallons').value,2.6417205236,1e-8,'Liters -> US gallons');
  input('c','');if($('f').value!=='')errors.push('Blank temperature must blank paired output');
  input('c','-274');if($('f').value!=='')errors.push('Below absolute zero must blank paired output');
  input('c','25');input('liters','-1');if($('gallons').value!=='')errors.push('Negative volume must blank paired output');
  input('liters','10');if(!document.querySelector('[aria-live]'))errors.push('Missing status announcement');
  if(!document.querySelector('svg[role="img"] title'))errors.push('Missing accessible instructional diagram');
 }catch(error){errors.push(error.message)}
 const node=document.createElement('output');node.id='smoke-test-result';node.textContent=errors.length?'FAIL: '+errors.join(' | '):'PASS: unit converter browser interactions';document.body.append(node);
},800));
</script>`;
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
const server=createServer((req,res)=>{
 let pathname;
 try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{res.writeHead(400).end();return}
 if(pathname==='/unit-converter/')pathname='/unit-converter/index.html';
 const file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}
 try{
  let body=readFileSync(file);
  if(pathname==='/unit-converter/index.html')body=Buffer.from(body.toString().replace('</body>',fixture+'</body>'));
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(body)
 }catch{res.writeHead(404).end('Not found')}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const port=server.address().port;
const chrome=process.env.CHROME_BIN||'google-chrome';
try{
 const html=await new Promise((resolve,reject)=>{const child=spawn(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--virtual-time-budget=5000','--dump-dom','http://127.0.0.1:'+port+'/unit-converter/']);let output='';let stderr='';const timer=setTimeout(()=>child.kill('SIGKILL'),25000);child.stdout.on('data',chunk=>output+=chunk);child.stderr.on('data',chunk=>stderr+=chunk);child.on('error',reject);child.on('close',code=>{clearTimeout(timer);if(code!==0)reject(new Error('Chrome exited '+code+': '+stderr.slice(-1000)));else resolve(output)})});
 assert.match(html,/PASS: unit converter browser interactions/,'Browser smoke assertions failed or did not complete');
 console.log('Headless Chrome Unit Converter smoke test passed.');
}finally{server.close()}
