import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.evaluateOnNewDocument(()=>{
  class MockSensor extends EventTarget{
   start(){window.__testSensor=this}
   stop(){if(window.__testSensor===this)window.__testSensor=null}
   reading(lux,stamp=performance.now()){this.illuminance=lux;this.timestamp=stamp;this.dispatchEvent(new Event('reading'))}
  }
  Object.defineProperty(window,'AmbientLightSensor',{value:MockSensor,configurable:true});
 });
 await page.setViewport({width:390,height:844});
 await page.goto((process.env.PPFD_BROWSER_ORIGIN||'http://127.0.0.1:8765')+'/ppfd-chart/',{waitUntil:'networkidle2'});
 await page.click('#lightLabAdvanced > summary');
 await page.click('#phoneOptions > summary');await page.select('#phoneLightSource','sensor');await page.click('#startPhoneLux');
 await page.evaluate(()=>window.__testSensor.reading(1000));
 await page.click('#luxCalibrationWizard > summary');
 for(const [id,value] of Object.entries({luxCalSpectrum:'white',luxCalDiffuser:'none',luxCalGeometry:'level',luxCalInstrument:'test meter',luxCalReferenceId:'test calibration'}))await page.type('#'+id,value);
 await page.click('#luxCalBegin');
 async function take(lux,ref){
  if(ref!==null)await page.type('#luxCalReference',String(ref));
  await page.click('#luxCalConfirm');await page.click('#luxCalCapture');
  for(let i=0;i<5;i++){await new Promise(r=>setTimeout(r,300));await page.evaluate(v=>window.__testSensor.reading(v),lux)}
  await page.waitForFunction(()=>!document.querySelector('#luxCalCapture').textContent.includes('waiting')&&document.querySelector('#luxCalConfirm').checked===false);
 }
 // Repeated callbacks for the same browser sample do not complete a window.
 await page.type('#luxCalReference','100');
 await page.click('#luxCalConfirm');await page.click('#luxCalCapture');
 await page.evaluate(()=>{window.__stamp=performance.now();window.__testSensor.reading(1000,window.__stamp)});
 for(let i=0;i<5;i++){await new Promise(r=>setTimeout(r,300));await page.evaluate(()=>window.__testSensor.reading(1000,window.__stamp))}
 assert.match(await page.$eval('#luxCalProgress',e=>e.textContent),/Fit 0/);
 assert.match(await page.$eval('#luxCalStatus',e=>e.textContent),/1 \/ 5/);
 // Finish with distinct, timely hardware timestamps rather than cached values.
 // The earlier gap exceeds the 1.5 second window; reset and recollect.
 await page.click('#luxCalReset');
 await page.click('#luxCalBegin');
 await page.$eval('#luxCalReference',e=>e.value='');
 await take(1000,100);await take(2000,200);await take(3000,300);
 assert.match(await page.$eval('#luxCalProgress',e=>e.textContent),/Fit 3/);
 await page.click('#luxCalHoldout');for(const v of [1200,1500,1800,2200,2800])await take(v,v/10);
 await page.click('#luxCalValidate');assert.match(await page.$eval('#luxCalStatus',e=>e.textContent),/Screening passed/);
 await page.click('#luxCalSave');assert.match(await page.$eval('#luxCalArchiveStatus',e=>e.textContent),/saved locally/);
 await take(2900,null);
 assert.match(await page.$eval('#luxCalStatus',e=>e.textContent),/outside-validated-range/);
 assert.equal(await page.$eval('#luxCalUse',e=>e.disabled),true);
 await take(2500,null);assert.match(await page.$eval('#luxCalResult',e=>e.textContent),/250/);
 await page.click('#luxCalUse');assert.equal(await page.$eval('#ppfd',e=>e.value),'250');
 assert.equal(await page.$eval('#method',e=>e.value),'estimate');
 await page.click('#stopPhoneLux');assert.match(await page.$eval('#luxCalProgress',e=>e.textContent),/Fit 0/);
 assert.equal(await page.$eval('#luxCalUse',e=>e.disabled),true);
 await page.reload({waitUntil:'networkidle2'});assert.match(await page.$eval('#luxCalArchiveStatus',e=>e.textContent),/saved locally/);
 assert.equal(await page.$eval('#luxCalUse',e=>e.disabled),true);assert.deepEqual(errors,[]);
 // Exercise the real JavaScript native bridge with synthetic Android state packets.
 const nativePage=await browser.newPage();nativePage.on('pageerror',e=>errors.push(e.message));
 await nativePage.evaluateOnNewDocument(()=>{
  window.__nativeSequence=0;window.__nativeSession=null;
  window.LightLabAmbient={postMessage(value){const p=JSON.parse(value);if(p.command==='start'){window.__nativeSession=p.session;window.__nativeSequence=0}else if(p.command==='stop')window.__nativeSession=null}};
  window.__state=(lux,stamp,age=0)=>window.LightLabAmbient.onmessage({data:JSON.stringify({type:'state',session:window.__nativeSession,
   sequence:++window.__nativeSequence,lux,maximumRange:100000,ageMs:0,sentAtEpochMs:Date.now(),sensorTimestampNs:String(stamp),hardwareAgeMs:age})});
 });
 await nativePage.setViewport({width:390,height:844});
 await nativePage.goto((process.env.PPFD_BROWSER_ORIGIN||'http://127.0.0.1:8765')+'/ppfd-chart/',{waitUntil:'networkidle2'});
 await nativePage.click('#lightLabAdvanced > summary');
 await nativePage.click('#phoneOptions > summary');await nativePage.select('#phoneLightSource','sensor');await nativePage.click('#startPhoneLux');
 await nativePage.evaluate(()=>window.__state(1000,100));
 await nativePage.click('#luxCalibrationWizard > summary');
 for(const [id,value] of Object.entries({luxCalSpectrum:'white',luxCalDiffuser:'none',luxCalGeometry:'level',luxCalInstrument:'test meter',luxCalReferenceId:'test calibration'}))await nativePage.type('#'+id,value);
 await nativePage.click('#luxCalBegin');
 await nativePage.type('#luxCalReference','100');
 await nativePage.click('#luxCalConfirm');await nativePage.click('#luxCalCapture');
 // Fresh transport with an old hardware observation remains useful for the
 // meter display but does not advance the qualification capture.
 await nativePage.evaluate(()=>window.__state(1010,100,5000));
 assert.equal(await nativePage.$eval('#phoneLux',e=>e.value),'1010');
 assert.match(await nativePage.$eval('#luxCalStatus',e=>e.textContent),/Collecting fresh ambient sensor events/);
 await nativePage.evaluate(()=>window.__state(1000,200));
 for(let i=0;i<5;i++){await new Promise(r=>setTimeout(r,300));await nativePage.evaluate(()=>window.__state(1000,200))}
 assert.match(await nativePage.$eval('#luxCalStatus',e=>e.textContent),/1 \/ 5/);
 assert.match(await nativePage.$eval('#luxCalProgress',e=>e.textContent),/Fit 0/);
 await nativePage.click('#luxCalReset');await nativePage.click('#luxCalBegin');
 await nativePage.$eval('#luxCalReference',e=>e.value='');await nativePage.type('#luxCalReference','100');
 await nativePage.click('#luxCalConfirm');await nativePage.click('#luxCalCapture');
 for(let i=0;i<5;i++){await new Promise(r=>setTimeout(r,300));await nativePage.evaluate(i=>window.__state(1000,300+i*100),i)}
 await nativePage.waitForFunction(()=>document.querySelector('#luxCalProgress').textContent.includes('Fit 1'));
 await nativePage.close();assert.deepEqual(errors,[]);
 console.log('Browser and native-bridge calibration UI lifecycle passed with simulated events (not hardware accuracy).');
}finally{await browser.close()}
