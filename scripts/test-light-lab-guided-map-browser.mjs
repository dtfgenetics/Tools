import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const p=await b.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.setViewport({width:390,height:844});await p.goto((process.env.PPFD_BROWSER_ORIGIN||'http://127.0.0.1:8765')+'/ppfd-chart/',{waitUntil:'networkidle2'});
 await p.click('[data-light-nav="map"]');await p.select('#rows','3');await p.select('#cols','3');
 await p.click('#guidedMapOptions > summary');await p.type('#guidedMapInstrument','Reference meter');
 await p.click('#guidedMapBegin');assert.match(await p.$eval('#guidedMapPosition',e=>e.textContent),/Row 1, column 1/);
 for(const [i,v] of [[0,0],[1,500],[2,600],[5,700]]){
  await p.type('#guidedMapReading',String(v));await p.click('#guidedMapConfirm');await p.click('#guidedMapCapture');
  assert.equal(await p.$$eval('#ppfdGrid input',(els,index)=>els[index].value,i),String(v));
  assert.equal(await p.$eval('#guidedMapReading',e=>e.value),'');
  assert.equal(await p.$eval('#guidedMapCapture',e=>e.disabled),true);
 }
 assert.match(await p.$eval('#guidedMapPosition',e=>e.textContent),/Row 2, column 2/);
 await p.click('#guidedMapUndo');assert.equal(await p.$$eval('#ppfdGrid input',els=>els[5].value),'');
 assert.match(await p.$eval('#guidedMapPosition',e=>e.textContent),/Row 2, column 3/);
 await p.$eval('#width',e=>{e.value='5';e.dispatchEvent(new Event('input',{bubbles:true}))});
 assert.match(await p.$eval('#guidedMapStatus',e=>e.textContent),/setup changed/);
 assert.equal(await p.$eval('#guidedMapCapture',e=>e.disabled),true);
 await p.click('#guidedMapBegin');assert.match(await p.$eval('#guidedMapStatus',e=>e.textContent),/empty grid/);
 assert.equal(await p.$$eval('#ppfdGrid input',els=>els[1].value),'500');
 assert.deepEqual(errors,[]);console.log('Guided map mobile browser lifecycle passed.');
}finally{await b.close()}
