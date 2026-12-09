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
 await page.click('#phoneOptions > summary');await page.click('#phoneCameraDiagnostics > summary');await page.click('#startPhoneCamera');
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
 await page.evaluate(()=>{window.__signal=100});
 await page.waitForFunction(()=>document.querySelector('#cameraCalResult').textContent.startsWith('500.0'),{timeout:10000});
 await page.click('#cameraCalConfirm');await page.click('#cameraCalUse');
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
