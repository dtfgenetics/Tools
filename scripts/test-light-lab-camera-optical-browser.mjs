import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try{
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:390,height:844});
 await page.goto((process.env.PPFD_BROWSER_ORIGIN||'http://127.0.0.1:8765')+'/ppfd-chart/',{waitUntil:'networkidle2'});
 await page.click('#phoneOptions > summary');
 await page.evaluate(()=>{
  const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  window.__facing=[];window.__exact=[];window.__audio=[];
  navigator.mediaDevices.getUserMedia=opts=>{window.__facing.push(opts.video.facingMode?.ideal??null);window.__exact.push(opts.video.deviceId?.exact??null);window.__audio.push(opts.audio);return get(opts)};
 });
 await page.click('#startPhoneCamera');
 await page.waitForFunction(()=>document.querySelector('#cameraQuality').textContent.includes('not a calibrated'),{timeout:15000});
 await page.evaluate(()=>window.__oldTrack=document.querySelector('#phoneCameraPreview').srcObject.getVideoTracks()[0]);
 await page.select('#phoneCameraFacing','user');
 await page.waitForFunction(()=>window.__facing.length===2&&document.querySelector('#cameraBrightness').textContent!=='—',{timeout:15000});
 assert.deepEqual(await page.evaluate(()=>window.__facing),['environment','user']);
 assert.equal(await page.evaluate(()=>window.__oldTrack.readyState),'ended');
 await page.waitForFunction(()=>!document.querySelector('#phoneCameraDeviceOptions').hidden&&document.querySelector('#phoneCameraDevice').options.length>1,{timeout:15000});
 const selected=await page.$eval('#phoneCameraDevice',e=>e.options[1].value);
 await page.evaluate(()=>window.__secondTrack=document.querySelector('#phoneCameraPreview').srcObject.getVideoTracks()[0]);
 await page.select('#phoneCameraDevice',selected);
 await page.waitForFunction(()=>window.__exact.length===3&&document.querySelector('#cameraBrightness').textContent!=='—',{timeout:15000});
 assert.equal(await page.evaluate(()=>window.__exact[2]),selected);
 assert.equal(await page.evaluate(()=>window.__secondTrack.readyState),'ended');
 assert.deepEqual(await page.evaluate(()=>window.__audio),[false,false,false]);
 assert.equal(await page.$eval('#ppfd',e=>e.value),'');
 await page.click('#stopPhoneCamera');
 assert.equal(await page.$eval('#cameraBrightness',e=>e.textContent),'—');
 assert.match(await page.$eval('#cameraQuality',e=>e.textContent),/Start camera/);
 assert.equal(await page.$eval('#phoneCameraDeviceOptions',e=>e.hidden),true);
 assert.equal(await page.$eval('#phoneCameraDevice',e=>e.options.length),1);
 await page.click('#cameraPhotoDiagnostics > summary');
 await page.evaluate(()=>{
  const files=new DataTransfer();files.items.add(new File([new Uint8Array([255,216,255,217])],'empty.jpg',{type:'image/jpeg'}));
  const el=document.querySelector('#cameraPhotoFile');el.files=files.files;el.dispatchEvent(new Event('change'));
 });
 await page.waitForFunction(()=>document.querySelector('#cameraPhotoMetadata').textContent.includes('unavailable'));
 await page.click('#cameraPhotoClear');
 assert.equal(await page.$eval('#cameraPhotoMetadata',e=>e.textContent),'No photo selected.');
 assert.equal(await page.$eval('#ppfd',e=>e.value),'');
 assert.deepEqual(errors,[]);
 console.log('Camera optical integration passed: simulated camera, switch cleanup, diagnostic isolation, invalid photo and reset.');
}finally{await browser.close()}
