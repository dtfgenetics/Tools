import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
console.log('Camera test browser launched.');
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:390,height:844});
 await page.evaluateOnNewDocument(()=>{
  navigator.mediaDevices.getUserMedia=async opts=>{
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
   const ctx=canvas.getContext('2d');
   const draw=setInterval(()=>{ctx.fillStyle='rgb(100,100,100)';ctx.fillRect(0,0,640,480)},100);
   const stream=canvas.captureStream(10),t=stream.getVideoTracks()[0];
   const stop=t.stop.bind(t);t.stop=()=>{clearInterval(draw);stop()};
   let settings={deviceId:'test-camera',exposureMode:'continuous',whiteBalanceMode:'continuous',exposureTime:100,iso:100,colorTemperature:5000,width:640,height:480};
   t.getCapabilities=()=>({exposureMode:['manual','continuous'],whiteBalanceMode:['manual','continuous'],exposureTime:{min:1,max:1000},iso:{min:50,max:800}});
   t.getSettings=()=>({...settings});t.applyConstraints=async c=>{settings={...settings,...c.advanced[0]}};
   window.__settings=patch=>{settings={...settings,...patch}};return stream;
  };
  window.__signal=50;
  CanvasRenderingContext2D.prototype.getImageData=function(){const data=new Uint8ClampedArray(64*64*4);for(let i=0;i<data.length;i+=4){data[i]=data[i+1]=data[i+2]=window.__signal;data[i+3]=255}return {data}};
 });
 await page.goto((process.env.PPFD_BROWSER_ORIGIN||'http://127.0.0.1:8765')+'/ppfd-chart/',{waitUntil:'networkidle2'});
 console.log('Light Lab loaded.');
 assert.match(await page.title(),/Light Lab/);
 await page.click('#lightLabAdvanced > summary');
 await page.click('#phoneOptions > summary');await page.click('#phoneCameraDiagnostics > summary');
 if(await page.$eval('#stopPhoneCamera',e=>e.disabled)===false)await page.click('#stopPhoneCamera');
 // Accelerate only the new startup watchdogs; retain the real camera lifecycle.
 await page.evaluate(()=>{
  const originalTimeout=window.setTimeout.bind(window);window.__lightLabOriginalTimeout=originalTimeout;
  window.setTimeout=(fn,ms,...args)=>originalTimeout(fn,ms===30000||ms===15000?300:ms,...args);
  window.__originalGetUserMedia=navigator.mediaDevices.getUserMedia;
  navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>{window.__latePermission=resolve});
 });
 await page.click('#startPhoneCamera');
 await page.waitForFunction(()=>document.querySelector('#phoneCameraStatus').textContent.includes('permission request timed out'));
 assert.equal(await page.$eval('#startPhoneCamera',e=>e.disabled),false);
 assert.equal(await page.$eval('#stopPhoneCamera',e=>e.disabled),true);
 await page.evaluate(async()=>{
  const late=await window.__originalGetUserMedia({});
  window.__lateTrack=late.getVideoTracks()[0];window.__latePermission(late);
  navigator.mediaDevices.getUserMedia=window.__originalGetUserMedia;
 });
 await page.waitForFunction(()=>window.__lateTrack.readyState==='ended');
 assert.equal(await page.$eval('#phoneCameraPreview',e=>e.srcObject),null);
 // A permission grant followed by stalled playback must release the stream too.
 await page.evaluate(()=>{
  const video=document.querySelector('#phoneCameraPreview');
  window.__originalPlay=video.play;
  video.play=()=>{window.__previewTrack=video.srcObject.getVideoTracks()[0];return new Promise(()=>{})};
 });
 await page.click('#startPhoneCamera');
 await page.waitForFunction(()=>document.querySelector('#phoneCameraStatus').textContent.includes('preview did not start'));
 assert.equal(await page.$eval('#startPhoneCamera',e=>e.disabled),false);
 assert.equal(await page.$eval('#phoneCameraPreview',e=>e.srcObject),null);
 assert.equal(await page.evaluate(()=>window.__previewTrack.readyState),'ended');
 await page.evaluate(()=>{document.querySelector('#phoneCameraPreview').play=window.__originalPlay});
 // Keep the normal startup time budget for the full calibration regression.
 await page.evaluate(()=>{window.setTimeout=window.__lightLabOriginalTimeout||window.setTimeout});
 await page.click('#startPhoneCamera');
 await page.waitForFunction(()=>document.querySelector('#phoneCameraPreview').srcObject!==null,{timeout:15000});
 console.log('Camera stream active.');
 for(const id of ['cameraCalDiffuser','cameraCalSpectrum','cameraCalGeometry','cameraCalInstrument'])await page.type('#'+id,'test setup');
 await page.click('#cameraCalBegin');
 assert.match(await page.$eval('#cameraCalStatus',e=>e.textContent),/three distinct/);
 async function take(signal,reference){
  await page.evaluate(x=>{window.__signal=x},signal);
  await new Promise(r=>setTimeout(r,4600));
  await page.type('#cameraCalReference',String(reference));await page.click('#cameraCalConfirm');await page.click('#cameraCalCapture');
  assert.match(await page.$eval('#cameraCalStatus',e=>e.textContent),/Reference captured/);
  console.log('Captured synthetic signal '+signal);
 }
 for(const x of [50,100,150])await take(x,x*5);
 await page.click('#cameraCalHoldout');for(const x of [60,75,90,110,140])await take(x,x*5);
 await page.click('#cameraCalValidate');assert.match(await page.$eval('#cameraCalStatus',e=>e.textContent),/Screening passed/);
 // Start with an in-range estimate, then verify the UI withdraws it at both
 // extremes even though both signals still fall inside the original fit.
 await page.evaluate(()=>{window.__signal=100});
 await page.waitForFunction(()=>document.querySelector('#cameraCalResult').textContent.startsWith('500.0'),{timeout:10000});
 await page.click('#cameraCalConfirm');
 assert.equal(await page.$eval('#cameraCalUse',e=>e.disabled),false);
 for(const x of [55,145]){
  await page.evaluate(x=>{window.__signal=x},x);
  await page.waitForFunction(()=>document.querySelector('#cameraCalResult').textContent.includes('outside the checked range'),{timeout:10000});
  assert.equal(await page.$eval('#cameraCalUse',e=>e.disabled),true);
  assert.notEqual(await page.$eval('#ppfd',e=>e.value),'500');
 }
 await page.evaluate(()=>{window.__signal=100});
 await page.waitForFunction(()=>document.querySelector('#cameraCalResult').textContent.startsWith('500.0'),{timeout:10000});
 await page.click('#cameraCalUse');
 assert.equal(await page.$eval('#ppfd',e=>e.value),'500');assert.equal(await page.$eval('#dliValue',e=>e.textContent),'21.6');
 assert.equal(await page.$eval('#method',e=>e.value),'estimate');
 await page.click('#meterSaveReading');assert.match(await page.$eval('#meterSaveStatus',e=>e.textContent),/saved/i);
 if(process.env.CAMERA_EVIDENCE_PATH)await (await page.$('#phone-light-meter')).screenshot({path:process.env.CAMERA_EVIDENCE_PATH});
 await page.evaluate(()=>window.__settings({iso:200}));
 await page.waitForFunction(()=>document.querySelector('#cameraCalStatus').textContent.includes('settings or setup changed'));
 assert.equal(await page.$eval('#cameraCalUse',e=>e.disabled),true);
 await page.click('#stopPhoneCamera');assert.equal(await page.$eval('#cameraCalResult',e=>e.textContent),'No camera PPFD estimate.');
 assert.deepEqual(errors,[]);
 console.log('Camera measurement UI passed with simulated frames/settings: fit, independent validation, 500 PPFD → 21.6 DLI, saving, settings invalidation and stop cleanup. Physical accuracy untested.');
}finally{await browser.close()}
