import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import puppeteer from 'puppeteer-core';
// Views switch on the async hashchange event, which also scrolls and moves focus.
// Wait for the switch to finish so the next click is not aimed at a moving target.
const viewReady=(page,view)=>page.waitForFunction(name=>
 !document.getElementById(name).hidden&&document.querySelector(`[data-light-nav="${name}"]`).getAttribute('aria-current')==='page',{},view);
const openView=async(page,view)=>{await page.click(`[data-light-nav="${view}"]`);await viewReady(page,view)};
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.evaluateOnNewDocument(()=>{
  let sequence=0;
  const device=new EventTarget();device.name='Fixture reference meter';
  device.gatt={connected:false,async connect(){this.connected=true;return this},disconnect(){this.connected=false},async getPrimaryService(){return {async getCharacteristic(){return {properties:{read:true},async readValue(){
   const d=new DataView(new ArrayBuffer(16));d.setUint8(0,1);d.setUint8(1,1);d.setUint8(2,1);d.setUint32(4,++sequence,true);d.setUint32(8,500000,true);d.setUint32(12,100,true);return d;
  }}}}}};
  Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{requestDevice:async()=>device}});
  window.AmbientLightSensor=class extends EventTarget{
   constructor(){super();window.testLuxSensor=this}
   start(){} stop(){}
   read(lux){this.illuminance=lux;this.dispatchEvent(new Event('reading'))}
  };
 });
 await p.setViewport({width:390,height:844});
 await p.goto((process.env.PPFD_BROWSER_ORIGIN||'http://127.0.0.1:8765')+'/ppfd-chart/',{waitUntil:'networkidle2'});
 await openView(p,'more');await p.click('#instrumentsOptions > summary');await p.click('[data-ble-connect]');
 await p.waitForFunction(()=>document.querySelector('[data-ble-use]').disabled===false);
 await p.click('[data-ble-use]');await p.waitForFunction(()=>location.hash==='#meter');await viewReady(p,'meter');
 assert.equal(await p.$eval('#ppfd',e=>e.value),'500');assert.equal(await p.$eval('#dliValue',e=>e.textContent),'21.6');
 assert.match(await p.$eval('#readingSourceStatus',e=>e.textContent),/Fixture reference meter.*snapshot/);
 assert.match(await p.$eval('#methodNote',e=>e.textContent),/not independently verified/);
 await p.click('#meterSaveReading');assert.match(await p.$eval('#meterSaveStatus',e=>e.textContent),/saved/);
 let rows=await p.evaluate(()=>window.THC.load('thc-light-lab-time-log-v1',[]));
 assert.equal(rows.length,1);assert.equal(rows[0].source,'bluetooth');assert.equal(rows[0].sourceLabel,'Fixture reference meter');
 assert.equal(rows[0].provenance,'copied-sensor-snapshot');assert.equal(rows[0].verification,'instrument-reported-unverified');assert.ok(rows[0].readingId);assert.equal(rows[0].basis,'ppfd');
 await p.click('#meterSaveReading');assert.match(await p.$eval('#meterSaveStatus',e=>e.textContent),/already saved/);
 await openView(p,'history');await p.click('#startLightAutoLog');
 assert.match(await p.$eval('#lightLogStatus',e=>e.textContent),/copied snapshot/);assert.equal(await p.$eval('#lightLogCount',e=>e.textContent),'1');
 assert.equal(await p.$eval('#stopLightAutoLog',e=>e.disabled),true);
 await openView(p,'meter');await p.$eval('#ppfd',e=>{e.value='750';e.dispatchEvent(new Event('input',{bubbles:true}))});
 assert.match(await p.$eval('#readingSourceStatus',e=>e.textContent),/Manual entry/);await p.click('#meterSaveReading');
 rows=await p.evaluate(()=>window.THC.load('thc-light-lab-time-log-v1',[]));assert.equal(rows.length,2);assert.equal(rows[1].source,'manual');assert.equal(rows[1].readingId,undefined);assert.equal(rows[1].provenance,'operator-entered-estimate');
 await p.click('#lightLabAdvanced > summary');
 await p.click('#phoneOptions > summary');
 assert.equal(await p.$eval('#phoneLightSource',e=>e.value),'sensor');
 assert.equal(await p.$eval('#phoneLightType',e=>e.value),'');
 assert.equal(await p.$eval('#phoneReferenceLux',e=>e.closest('.field').hidden),true);
 assert.equal(await p.$eval('#phoneReferenceLux',e=>getComputedStyle(e.closest('.field')).display),'none');
 await p.select('#phoneLightSource','manual');await p.select('#phoneLightType','reference');
 for(const [id,value] of Object.entries({phoneLux:'15000',phoneReferenceLux:'10000',phoneReferencePpfd:'200',phoneReferenceContext:'Same fixture and reference meter'}))await p.type('#'+id,value);
 await p.click('#applyPhoneLux');assert.equal(await p.$eval('#ppfd',e=>e.value),'300');
 assert.match(await p.$eval('#readingSourceStatus',e=>e.textContent),/Lux reference.*snapshot/);
 await p.click('#meterSaveReading');rows=await p.evaluate(()=>window.THC.load('thc-light-lab-time-log-v1',[]));
 assert.equal(rows.length,3);assert.equal(rows[2].source,'manual-lux');assert.equal(rows[2].verification,'experimental-reference-estimate');
 await openView(p,'history');await p.reload({waitUntil:'networkidle2'});
 assert.equal(await p.$eval('#lightLogCount',e=>e.textContent),'3');assert.match(await p.$eval('#lightLogStatus',e=>e.textContent),/3 saved/);
 await p.$eval('#ppfd',e=>{e.value='100';e.dispatchEvent(new Event('input',{bubbles:true}))});await p.click('#startLightAutoLog');
 assert.equal(await p.$eval('#stopLightAutoLog',e=>e.disabled),false);
 rows=await p.evaluate(()=>window.THC.load('thc-light-lab-time-log-v1',[]));assert.equal(rows.at(-1).provenance,'repeated-display-model');assert.equal(await p.$eval('#lightLogIntegral',e=>e.textContent),'—');
 await openView(p,'more');await p.click('#instrumentsOptions > summary');await p.click('[data-ble-connect]');
 await p.waitForFunction(()=>document.querySelector('[data-ble-use]').disabled===false);await p.click('[data-ble-use]');
 await p.waitForFunction(()=>location.hash==='#meter');
 assert.equal(await p.$eval('#stopLightAutoLog',e=>e.disabled),true,'transfer must stop an existing auto-log timer immediately');
 assert.equal((await p.evaluate(()=>window.THC.load('thc-light-lab-time-log-v1',[]))).length,4);
 await viewReady(p,'meter');
 await p.click('#lightLabAdvanced > summary');
 await p.click('#phoneOptions > summary');
 await p.select('#phoneLightSource','sensor');await p.select('#phoneLightType','led-neutral');
 await p.click('#startPhoneLux');
 await p.evaluate(async()=>{for(let i=0;i<5;i++){window.testLuxSensor.read(10000);await new Promise(r=>setTimeout(r,300))}});
 await p.waitForFunction(()=>Number(document.querySelector('#ppfd').value)>140);
 assert.ok(Math.abs(Number(await p.$eval('#ppfd',e=>e.value))-143.346613)<.001);
 assert.match(await p.$eval('#readingSourceStatus',e=>e.textContent),/Spectrum estimate: Neutral white LED/);
 assert.equal(await p.$eval('#dliValue',e=>e.textContent),'6.2');
 await p.click('#meterSaveReading');rows=await p.evaluate(()=>window.THC.load('thc-light-lab-time-log-v1',[]));
 assert.equal(rows.at(-1).verification,'spectrum-estimate-unverified');
 await p.click('#stopPhoneLux');assert.equal(await p.$eval('#ppfd',e=>e.value),'','stopping the sensor clears its automatic estimate');
 // Exercise the actual unsupported-sensor fallback, including Meter and History.
 await p.evaluate(()=>{window.AmbientLightSensor=undefined});
 await p.click('#startPhoneLux');
 assert.match(await p.$eval('#phoneLightStatus',e=>e.textContent),/does not expose an ambient-light sensor/);
 await p.select('#phoneLightSource','manual');
 await p.select('#phoneLightType','led-neutral');
 await p.type('#phoneLux','10000');
 assert.equal(await p.$eval('#ppfd',e=>e.value),'','manual estimate must not silently overwrite Meter');
 assert.equal(await p.$eval('#applyPhoneLux',e=>e.disabled),false);
 await p.click('#applyPhoneLux');
 assert.ok(Math.abs(Number(await p.$eval('#ppfd',e=>e.value))-143.346613)<.001);
 assert.equal(await p.$eval('#dliValue',e=>e.textContent),'6.2');
 assert.match(await p.$eval('#readingSourceStatus',e=>e.textContent),/Manual lux spectrum estimate: Neutral white LED.*snapshot/);
 await p.click('#meterSaveReading');rows=await p.evaluate(()=>window.THC.load('thc-light-lab-time-log-v1',[]));
 assert.equal(rows.at(-1).source,'manual-lux');
 assert.equal(rows.at(-1).verification,'spectrum-estimate-unverified');
 assert.ok(rows.at(-1).readingId);
 await p.select('#phoneLightType','red-blue');
 assert.equal(await p.$eval('#applyPhoneLux',e=>e.disabled),true);
 assert.match(await p.$eval('#phoneLightStatus',e=>e.textContent),/needs reference calibration/);
 // Synthetic native V2 transport on the actual page, not an optical test.
 const nativeFixture=JSON.parse(readFileSync(new URL('../light-engine/ios-signal/Tests/THCSignalTests/Fixtures/locked-profile.json',import.meta.url),'utf8'));
 await p.evaluate(f=>{
  const at=Date.now(),shift=at-f.capture.completedAtEpochMs;
  for(const o of f.corpus.observations)o.capture.completedAtEpochMs+=shift;
  f.capture.completedAtEpochMs=at;
  document.dispatchEvent(new CustomEvent('lightlab:native-camera-capture',{detail:{schema:'thc-native-camera-reading@2',
   id:'synthetic-native-browser-test',capturedAtEpochMs:at,calibrationEvidence:f.corpus,capture:f.capture}}));
 },nativeFixture);
 assert.equal(await p.$eval('#ppfd',e=>e.value),'225');
 assert.equal(await p.$eval('#dliValue',e=>e.textContent),'9.7');
 assert.match(await p.$eval('#readingSourceStatus',e=>e.textContent),/Native camera reference.*snapshot/);
 await p.evaluate(()=>document.dispatchEvent(new CustomEvent('lightlab:native-camera-state',{detail:{state:'paused'}})));
 assert.equal(await p.$eval('#ppfd',e=>e.value),'');
 assert.equal(await p.$eval('#dliValue',e=>e.textContent),'—');
 assert.match(await p.$eval('#readingSourceStatus',e=>e.textContent),/camera measurement paused/);
 await p.$eval('#ppfd',e=>{e.value='400';e.dispatchEvent(new Event('input',{bubbles:true}))});
 await p.evaluate(()=>document.dispatchEvent(new CustomEvent('lightlab:native-camera-state',{detail:{state:'paused'}})));
 assert.equal(await p.$eval('#ppfd',e=>e.value),'400','native pause must preserve a later manual reading');
 assert.deepEqual(errors,[]);
 console.log('Synthetic iPhone V2 browser transfer, calculated DLI and pause clearing passed.');
 console.log('Connected-meter browser flow passed: actual protocol decode → fresh transfer → DLI → provenance/history; duplicate and frozen auto-log rejection; manual override and reload. Hardware transport is simulated.');
 // Single-click connection on actual responsive markup, with simulated sensors.
 for(const width of [390,1280]){
  const q=await browser.newPage(),errs=[];q.on('pageerror',e=>errs.push(e.message));
  await q.setViewport({width,height:844});
  await q.evaluateOnNewDocument(()=>{
   window.sensorStarts=0;window.cameraStarts=0;window.bleStarts=0;
   window.AmbientLightSensor=class extends EventTarget{
    constructor(){super();window.quickSensor=this}
    start(){window.sensorStarts++}
    stop(){this.stopped=true}
    read(lux){this.illuminance=lux;this.timestamp=performance.now();this.dispatchEvent(new Event('reading'))}
   };
   Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{requestDevice:async()=>{window.bleStarts++;throw new DOMException('cancelled','NotFoundError')}}});
   if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{window.cameraStarts++;throw new Error('must not request camera')};
  });
  await q.goto((process.env.PPFD_BROWSER_ORIGIN||'http://127.0.0.1:8765')+'/ppfd-chart/',{waitUntil:'networkidle2'});
  assert.equal(await q.evaluate(()=>sensorStarts),0);
  assert.equal(await q.evaluate(()=>bleStarts),0);
  await q.click('#lightLabAdvanced > summary');
  assert.equal(await q.$eval('#lightLabOtherSources',e=>e.open),false);
  assert.equal(await q.$eval('#luxCalibrationWizard',e=>e.open),false);
  await q.click('#lightLabConnect');
  assert.equal(await q.evaluate(()=>sensorStarts),1);
  assert.equal(await q.$eval('#phoneOptions',e=>e.open),true);
  await q.evaluate(()=>quickSensor.dispatchEvent(new Event('error')));
  await q.waitForFunction(()=>document.querySelector('#lightLabConnectStatus').textContent.includes('permission denied'));
  assert.equal(await q.$eval('#ppfd',e=>e.value),'');
  await q.click('#lightLabConnect');
  assert.equal(await q.evaluate(()=>sensorStarts),2);

  await q.evaluate(()=>quickSensor.read(0));
  assert.equal(await q.$eval('#ppfd',e=>e.value),'');
  assert.equal(await q.$eval('#lightLabCalibrationLink',e=>e.hidden),true);
  await q.evaluate(async()=>{for(let i=0;i<5;i++){quickSensor.read(10000);await new Promise(r=>setTimeout(r,300))}});
  await q.waitForFunction(()=>document.querySelector('#lightLabConnectStatus').textContent.includes('Phone light detected'));
  assert.equal(await q.$eval('#luxCalibrationWizard',e=>e.open),false,'Handshake must not force quantum-meter calibration');
  assert.equal(await q.$eval('#lightLabQuickMeasure',e=>e.hidden),false);
  assert.equal(await q.$eval('#lightLabCalibrationLink',e=>e.hidden),false);
  assert.equal(await q.$eval('#ppfd',e=>e.value),'','Handshake alone cannot create calibrated PPFD');
  assert.equal(await q.$eval('#luxCalUse',e=>e.disabled),true);
  await q.select('#lightLabQuickLightType','led-neutral');
  await q.evaluate(async()=>{for(let i=0;i<6;i++){quickSensor.read(10000);await new Promise(r=>setTimeout(r,300))}});
  await q.waitForFunction(()=>document.querySelector('#ppfd').value!==''&&document.querySelector('#dliValue').textContent!=='—');
  assert.match(await q.$eval('#lightLabConnectStatus',e=>e.textContent),/experimental phone estimate/i);
  assert.match(await q.$eval('#readingSourceStatus',e=>e.textContent),/Spectrum estimate/);
  await q.$eval('#lightLabQuickLightType',e=>{e.value='';e.dispatchEvent(new Event('change',{bubbles:true}))});
  await q.waitForFunction(()=>document.querySelector('#lightLabCalibrationLink').hidden,{timeout:7000});
  assert.match(await q.$eval('#lightLabConnectStatus',e=>e.textContent),/fresh, stable/);
  await q.click('#lightLabConnect');
  assert.equal(await q.evaluate(()=>quickSensor.stopped),true);
  await q.evaluate(()=>{window.AmbientLightSensor=undefined});
  await q.click('#lightLabConnect');
  await q.waitForFunction(()=>location.hash==='#externalMeterPanel'&&window.bleStarts===1);await viewReady(q,'more');
  await q.waitForFunction(()=>document.querySelector('[data-ble-status]').textContent.includes('cancelled'));
  assert.ok(await q.evaluate(()=>cameraStarts)>=1,'Opening the meter requests the camera for the grower reading');
  await openView(q,'meter');
  await q.evaluate(()=>Object.defineProperty(navigator,'bluetooth',{configurable:true,value:undefined}));
  await q.click('#lightLabConnect');
  assert.equal(await q.evaluate(()=>document.activeElement.id),'ppfd');
  assert.equal(await q.$eval('#ppfd',e=>e.value),'');
  assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errs,[]);
  await q.close();
 }
 console.log('One-click handshake: phone, zero/stale rejection, reference setup, disconnect, Bluetooth chooser cancellation and manual fallback passed at 390/1280 widths.');
}finally{await browser.close()}
