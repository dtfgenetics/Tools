import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import './test-light-lab-navigation.mjs';
import './test-light-lab-external-meter-ui.mjs';

const origin=process.env.PPFD_BROWSER_ORIGIN||'http://127.0.0.1:8765';
const chrome=process.env.CHROME_PATH||'/usr/bin/chromium';
const errors=[];
const browser=await puppeteer.launch({
 executablePath:chrome,headless:true,
 args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']
});
try{
 const page=await browser.newPage();
 page.on('pageerror',error=>errors.push('JavaScript: '+error.message));
 page.on('response',response=>{
   if(response.status()>=400&&response.url().startsWith(origin+'/assets/'))
     errors.push('Broken owned asset: '+response.status()+' '+response.url());
 });
 await page.setViewport({width:390,height:844,deviceScaleFactor:1});
 const response=await page.goto(origin+'/ppfd-chart/',{waitUntil:'networkidle2',timeout:30000});
 assert.equal(response?.status(),200,'Light Lab HTML must load');
 await page.waitForFunction(()=>document.querySelectorAll('[data-light-view]:not([hidden])').length===1&&document.querySelector('#readingOut')?.textContent.trim().length>0,{timeout:12000});
 await page.waitForFunction(()=>document.querySelector('#lightLabGrowerPpfd')?.textContent.trim().length>0,{timeout:12000});
 await page.waitForFunction(()=>{
   const ppfd=document.querySelector('#lightLabGrowerPpfd')?.textContent.trim();
   const verdict=document.querySelector('#lightLabVerdict')?.textContent||'';
   const detected=document.querySelector('#lightLabDetectedSource')?.textContent||'';
   return ppfd && ppfd!=='—' && /Too low|Good|Too high/.test(verdict) && /^Detected: /.test(detected);
 },{timeout:15000});
 assert.equal(await page.$eval('#lightLabSourceOverride',el=>el.closest('#lightLabAdvanced')!==null),true);
 const gotoView=async view=>{await page.click('[data-light-nav="'+view+'"]');await page.waitForFunction(v=>document.querySelector('[data-light-view="'+v+'"]').hidden===false&&document.querySelectorAll('[data-light-view]:not([hidden])').length===1,{},view);};
 const openDisclosure=async id=>{if(!await page.$eval('#'+id,el=>el.open))await page.click('#'+id+' > summary');};
 await openDisclosure('lightLabAdvanced');
 const initialPpfd=await page.$eval('#ppfd',el=>el.value);
 assert.ok(initialPpfd===''||Number(initialPpfd)>=0,'Initial PPFD must be empty or a live camera estimate');
 assert.equal(await page.$eval('#phoneOptions',el=>el.open),false);
 await page.$eval('#ppfd',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.equal(await page.$eval('#dliValue',el=>el.textContent),'—');
 await page.$eval('#ppfd',el=>{el.value='700';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.equal(await page.$eval('#dliValue',el=>el.textContent),'30.2',
   '700 µmol/m²/s for 12 hours should produce 30.24 mol/m²/day');
 await page.$eval('#ppfd',el=>{el.value='500';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.equal(await page.$eval('#dliValue',el=>el.textContent),'21.6',
   '500 µmol/m²/s for 12 hours should produce 21.6 mol/m²/day');
 await openDisclosure('lightLabOtherSources');
 assert.equal(await page.$$eval('.lightlab-source-links a',links=>links.filter(link=>link.getBoundingClientRect().height>=44).length),3);
 await page.click('.lightlab-source-links a[href="#externalMeterPanel"]');
 await page.waitForFunction(()=>document.querySelector('#instrumentsOptions').open&&!document.querySelector('[data-light-view="more"]').hidden);
 await gotoView('meter');
 await page.click('.lightlab-source-links a[href="#phone-light-meter"]');
 await page.waitForFunction(()=>document.querySelector('#phoneOptions').open);
 assert.equal(await page.$eval('#phoneCameraDiagnostics',el=>el.open),false);
 await openDisclosure('phoneCameraDiagnostics');
 // Camera stream lifecycle, using Chromium's fake camera only (not accuracy validation).
 await page.click('#startPhoneCamera');
 await page.waitForFunction(()=>document.querySelector('#cameraBrightness').textContent!=='—',{timeout:15000});
 assert.equal(await page.$eval('#phoneCameraPreview',el=>el.srcObject.getAudioTracks().length),0);
 assert.equal(await page.$eval('#ppfd',el=>el.value),'500','A typed meter reading must stay in place while the camera is only being inspected');
 assert.match(await page.$eval('#lightLabAccuracyNote',el=>el.textContent),/Uncalibrated phone estimate/);
 // Inject hardware capability responses on the real stream track to exercise unsupported,
 // ignored, confirmed and drifting settings without pretending fake-camera optical accuracy.
 await page.evaluate(()=>{
   const t=document.querySelector('#phoneCameraPreview').srcObject.getVideoTracks()[0];
   window.__exposureFixture={exposureMode:'continuous',exposureTime:100,iso:200};
   t.getCapabilities=()=>({exposureMode:['continuous','manual'],exposureTime:{min:1,max:1000},iso:{min:50,max:800}});
   t.getSettings=()=>({...window.__exposureFixture});
   t.applyConstraints=async()=>{};
 });
 await page.$eval('#cameraControls',el=>el.open=true);
 await page.waitForFunction(()=>!document.querySelector('#lockCameraExposure').disabled);
 await page.click('#lockCameraExposure');
 await page.waitForFunction(()=>document.querySelector('#cameraExposureStatus').textContent.includes('did not confirm'));
 await page.evaluate(()=>{
   const t=document.querySelector('#phoneCameraPreview').srcObject.getVideoTracks()[0];
   t.applyConstraints=async c=>Object.assign(window.__exposureFixture,c.advanced[0]);
 });
 await page.click('#lockCameraExposure');
 await page.waitForFunction(()=>document.querySelector('#cameraExposureStatus').textContent.includes('Manual exposure and ISO reported'));
 await page.evaluate(()=>window.__exposureFixture.iso=300);
 await page.waitForFunction(()=>document.querySelector('#cameraExposureStatus').textContent.includes('no lock is claimed'));
 await page.click('#unlockCameraExposure');
 await page.waitForFunction(()=>document.querySelector('#cameraExposureStatus').textContent.includes('Manual exposure available'));
 assert.equal(await page.$eval('#ppfd',el=>el.value),'500');
 await page.evaluate(()=>{window.__cameraTestTrack=document.querySelector('#phoneCameraPreview').srcObject.getVideoTracks()[0]});
 await page.click('#stopPhoneCamera');
 assert.equal(await page.evaluate(()=>window.__cameraTestTrack.readyState),'ended');
 assert.equal(await page.$eval('#cameraBrightness',el=>el.textContent),'—');
 assert.equal(await page.$eval('#lockCameraExposure',el=>el.disabled),true);
 assert.equal(await page.$eval('#phoneCameraPreview',el=>el.srcObject===null),true);
 await page.evaluate(()=>{window.__cameraOriginal=navigator.mediaDevices.getUserMedia;navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('denied','NotAllowedError'))});
 await page.click('#startPhoneCamera');
 await page.waitForFunction(()=>document.querySelector('#phoneCameraStatus').textContent.includes('permission denied'));
 assert.equal(await page.$eval('#startPhoneCamera',el=>el.disabled),false);
 await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=window.__cameraOriginal});
 // Invalid user input must not silently become a plausible numerical DLI.
 await page.$eval('#ppfd',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.match(await page.$eval('#readingOut',el=>el.textContent),/Enter a PPFD reading/);
 assert.equal(await page.$eval('#dliValue',el=>el.textContent),'—');
 assert.equal(await page.$eval('#requiredPpfd',el=>el.textContent),'—');
 await page.$eval('#ppfd',el=>{el.value='500';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.$eval('#hours',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.equal(await page.$eval('#dliValue',el=>el.textContent),'—',
   'Blank photoperiod must not fall back to a fictional 12-hour day');
 await page.$eval('#hours',el=>{el.value='12';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.equal(await page.$eval('#dliValue',el=>el.textContent),'21.6');


 await gotoView('history');
 // Logger must not fabricate zero-valued measurements from empty fields.
 await page.$eval('#ppfd',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.click('#logCurrentReading');
 assert.match(await page.$eval('#lightLogStatus',el=>el.textContent),/valid PPFD reading/);
 assert.equal(await page.$eval('#lightLogCount',el=>el.textContent),'0',
   'Blank live PPFD cannot create a zero reading in the stored log');
 await page.click('#startLightAutoLog');
 assert.equal(await page.$eval('#stopLightAutoLog',el=>el.disabled),true,
   'Auto logging must not start on an invalid initial reading');
 await page.$eval('#ppfd',el=>{el.value='500';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.$eval('#logNote',el=>{el.value='<img src=x onerror=alert(1)>';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.click('#logCurrentReading');
 assert.equal(await page.$eval('#lightLogCount',el=>el.textContent),'1');
 assert.equal(await page.$eval('#lightLogRows',el=>el.querySelectorAll('tr').length),1,
   'Logging must render the saved reading without a runtime exception');
 assert.equal(await page.$eval('#lightLogRows',el=>el.querySelector('img')),null,
   'User-entered notes must be displayed as escaped text');
 assert.match(await page.$eval('#lightLogRows',el=>el.textContent),/<img src=x onerror=alert\(1\)>/);
 await page.$eval('#ppfd',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.click('#logCurrentReading');
 assert.equal(await page.$eval('#lightLogCount',el=>el.textContent),'1',
   'An invalid second measurement must not overwrite or append data');
 await page.$eval('#ppfd',el=>{el.value='500';el.dispatchEvent(new Event('input',{bubbles:true}));});

 // A previously saved or imported corrupted log must not pollute measurements.
 const storedLog=await page.evaluate(()=>{
   const key='thc-light-lab-time-log-v1';
   const before=window.THC.load(key,[]);
   const sample={id:'valid-extra',at:'2026-11-19T12:00:00.000Z',value:0,basis:'ppfd',method:'meter',note:'validated zero'};
   const invalids=[
     {...sample,id:'missing',value:null},
     {...sample,id:'blank',value:'  '},
     {...sample,id:'negative',value:-1},
     {...sample,id:'above-range',value:3001},
     {...sample,id:'boolean',value:false},
     {...sample,id:'date',at:'invalid-date'},
   ];
   window.THC.save(key,[...before,...invalids,sample]);
   return before;
 });
 await page.select('#logMeasurementType','epar');
 await page.select('#logMeasurementType','ppfd');
 assert.equal(await page.$eval('#lightLogCount',el=>el.textContent),'2',
   'Only the original valid reading and legitimate PPFD=0 may survive corrupted saved data');
 await page.evaluate(rows=>window.THC.save('thc-light-lab-time-log-v1',rows),storedLog);
 await page.select('#logMeasurementType','epar');
 await page.select('#logMeasurementType','ppfd');
 assert.equal(await page.$eval('#lightLogCount',el=>el.textContent),'1',
   'Restoring the valid log must restore the original measurement count');

 // Do not silently evict the first reading when the legacy store is full.
 const fullLog=await page.evaluate(()=>{
  const key='thc-light-lab-time-log-v1',before=JSON.parse(localStorage.getItem(key));
  const rows=Array.from({length:2000},(_,i)=>({...before[0],id:'capacity-'+i,at:new Date(1767225600000+i*1000).toISOString()}));
  const raw=JSON.stringify(rows);localStorage.setItem(key,raw);return raw;
 });
 await page.click('#logCurrentReading');
 assert.match(await page.$eval('#lightLogStatus',el=>el.textContent),/No older reading was removed/);
 assert.equal(await page.evaluate(()=>localStorage.getItem('thc-light-lab-time-log-v1')),fullLog);
 await page.click('#startLightAutoLog');
 assert.equal(await page.$eval('#stopLightAutoLog',el=>el.disabled),true);
 await page.evaluate(()=>localStorage.setItem('thc-light-lab-time-log-v1','{broken'));
 await page.click('#logCurrentReading');
 assert.match(await page.$eval('#lightLogStatus',el=>el.textContent),/Saved history is unreadable/);
 assert.equal(await page.evaluate(()=>localStorage.getItem('thc-light-lab-time-log-v1')),'{broken');
 await page.evaluate(()=>{window.THC.downloadText=(name,text)=>{window.recoveryProof={name,text}}});
 await page.click('#backupLightLogRaw');
 assert.deepEqual(await page.evaluate(()=>window.recoveryProof),{name:'thc-light-log-recovery.txt',text:'{broken'});
 const invalid={id:'invalid-recovery',basis:'ppfd',at:'2026-01-01T00:00:00Z',value:[500]};
 const epar={...storedLog[0],id:'separate-basis',basis:'epar'};
 await page.evaluate(rows=>window.THC.save('thc-light-lab-time-log-v1',rows),[...storedLog,invalid,epar]);
 await page.click('#logCurrentReading');
 const appended=await page.evaluate(()=>window.THC.load('thc-light-lab-time-log-v1',[]));
 assert.equal(appended.length,4);assert.deepEqual(appended[1],invalid);assert.deepEqual(appended[2],epar);
 await page.evaluate(rows=>window.THC.save('thc-light-lab-time-log-v1',rows),storedLog);
 await page.select('#logMeasurementType','epar');await page.select('#logMeasurementType','ppfd');
 assert.equal(await page.$eval('#lightLogCount',el=>el.textContent),'1');

 await gotoView('meter');
 assert.equal(await page.$eval('#ppfd',el=>el.value),'500','Changing views preserves current reading');
 await openDisclosure('scheduleOptions');
 await page.click('#loadScheduleExample');
 await page.$eval('#lightPattern',el=>{el.closest('details').open=true;});
 assert.match(await page.$eval('#scheduleDli',el=>el.textContent),/^27\.4\b/,
   'Three-block schedule should integrate 300×1 + 700×10 + 300×1 PPFD-hours');
 await page.select('#lightPattern','variable');
 assert.match(await page.$eval('#readingOut',el=>el.textContent),/27\.4.*DLI.*schedule/,
   'Primary readout and DLI card must use the same selected schedule');
 await page.$eval('#ppfd',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});

 assert.equal(await page.$eval('#dliValue',el=>el.textContent),'27.4',
   'Variable light model must use schedule rather than stable PPFD input');
 await page.click('#clearSchedule');
 assert.equal(await page.$eval('#dliValue',el=>el.textContent),'—',
   'An incomplete variable schedule must not show a stale previous DLI');
 assert.match(await page.$eval('#dliCaution',el=>el.textContent),/Complete every schedule block/);
 await page.$eval('#ppfd',el=>{el.value='500';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.select('#lightPattern','constant');
 assert.equal(await page.$eval('#dliValue',el=>el.textContent),'21.6');

 await gotoView('more');
 await openDisclosure('calibrationOptions');
 // Fixture calibration must not convert blank dimmer or photoperiod
 // into misleading estimates. PPFD interpolation is independent of hours.
 await page.$eval('#calibrationPoints',el=>{el.value='0:0\n50:500\n50.0:700\n100:1000';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.match(await page.$eval('#calibrationStatus',el=>el.textContent),/Duplicate dimmer percentage 50%/);
 assert.equal(await page.$eval('#calibrationPoints',el=>el.getAttribute('aria-invalid')),'true');
 assert.equal(await page.$eval('#calibrationPoints',el=>el.getAttribute('aria-describedby')),'calibrationStatus');
 assert.equal(await page.$eval('#calibrationEstimate',el=>el.textContent),'—');
 assert.equal(await page.$eval('#calibrationDli',el=>el.textContent),'—');
 await page.$eval('#calibrationPoints',el=>{el.value='0:0\n50:500\n100:1000';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.$eval('#dimmer',el=>{el.value='50';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.$eval('#ppfd',el=>{el.value='700';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.click('#useCurrentCalibrationReading');
 assert.match(await page.$eval('#calibrationStatus',el=>el.textContent),/already exists/);
 assert.equal(await page.$eval('#calibrationPoints',el=>el.value),'0:0\n50:500\n100:1000');
 await page.$eval('#dimmer',el=>{el.value='75';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.click('#useCurrentCalibrationReading');
 assert.match(await page.$eval('#calibrationPoints',el=>el.value),/75:700/);
 await page.$eval('#calibrationPoints',el=>{el.value='0:0\n100:1000';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.$eval('#calibrationTargetDimmer',el=>{el.value='50';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.match(await page.$eval('#calibrationEstimate',el=>el.textContent),/^500 /);
 assert.match(await page.$eval('#calibrationDli',el=>el.textContent),/^21\.6 /);
 await page.$eval('#hours',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.match(await page.$eval('#calibrationEstimate',el=>el.textContent),/^500 /,
   'Calibrated PPFD must remain available without a photoperiod');
 assert.equal(await page.$eval('#calibrationDli',el=>el.textContent),'—',
   'Missing photoperiod cannot silently imply a 12-hour light day');
 assert.match(await page.$eval('#calibrationStatus',el=>el.textContent),/requires a valid/);
 await page.$eval('#calibrationTargetDimmer',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.equal(await page.$eval('#calibrationTargetDimmer',el=>el.getAttribute('aria-invalid')),'true');
 assert.equal(await page.$eval('#calibrationEstimate',el=>el.textContent),'—',
   'Missing dimmer target must not be interpreted as a valid 0% setting');
 assert.equal(await page.$eval('#calibrationDli',el=>el.textContent),'—');
 await page.$eval('#calibrationTargetDimmer',el=>{el.value='50';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.$eval('#hours',el=>{el.value='12';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.match(await page.$eval('#calibrationDli',el=>el.textContent),/^21\.6 /);

 await gotoView('map');
 // Existing map data requires explicit confirmation before replacement.
 const confirmMapAction = async selector => {
   let message, accepted;
   const handler = dialog => { message=dialog.message(); accepted=dialog.accept(); };
   page.once('dialog',handler);
   try{
     await page.click(selector);
     await accepted;
     assert.match(message??'',/replaces the current map/,'Replacement must ask before discarding a populated map');
   }finally{page.off('dialog',handler);}
 };
 await page.click('#sampleMap');
 assert.equal(await page.$eval('#ppfdGrid',el=>el.querySelectorAll('input[aria-label]').length),16);
 assert.match(await page.$eval('#mapProgress',el=>el.textContent),/16 of 16/);
 // Map-DLI must not borrow a fictional 12-hour photoperiod.
 await page.$eval('#hours',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.equal(await page.$eval('#dliRange',el=>el.textContent),'—',
   'Map DLI range must be withheld when current photoperiod is blank');
 await page.$eval('#hours',el=>{el.value='12';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.notEqual(await page.$eval('#dliRange',el=>el.textContent),'—');
 // A blank PPFD value must not silently fill every canopy sample with zero.
 await page.$eval('#ppfd',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.click('#fillReading');
 assert.equal(await page.$eval('#ppfdGrid',el=>el.querySelector('input')?.value),'510',
   'Invalid live reading must preserve existing measured map cells');
 assert.match(await page.$eval('#sessionStatus',el=>el.textContent),/valid PPFD reading/,
   'Invalid fill operation should explain what the user needs to supply');
 await page.$eval('#ppfd',el=>{el.value='500';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await confirmMapAction('#fillReading');
 assert.equal(await page.$eval('#ppfdGrid',el=>[...el.querySelectorAll('input')].every(i=>i.value==='500')),true,
   'Valid current PPFD must still populate the selected map grid');

 await confirmMapAction('#clearMap');
 assert.match(await page.$eval('#mapProgress',el=>el.textContent),/0 of 16/);
 const cells=await page.$eval('#ppfdGrid',el=>[...el.querySelectorAll('input')].every(i=>i.value===''));
 assert.equal(cells,true,'Cleared map must clear rendered grid inputs');

 for(const width of [320,390,430,768,1280]){
  await page.setViewport({width,height:844,deviceScaleFactor:1});
  for(const view of ['meter','map','history','more']){
   await gotoView(view);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
   assert.ok(overflow<=2,view+' view overflows at '+width+'px by '+overflow+'px');
   assert.equal(await page.$eval('[data-light-nav="'+view+'"]',el=>el.getAttribute('aria-current')),'page');
  }
 }
 await page.goto(origin+'/ppfd-chart/#fixture-calibration',{waitUntil:'networkidle2'});
 await page.waitForFunction(()=>!document.querySelector('#more').hidden&&document.querySelector('#calibrationOptions').open);
 await gotoView('meter');
 await page.goBack();
 await page.waitForFunction(()=>!document.querySelector('#more').hidden);

 assert.deepEqual(errors,[],'Browser JavaScript errors and missing local assets are release failures');
 console.log('PPFD browser acceptance passed: known-answer DLI, live updates, variable schedule, invalid-state clearing, map, mobile/desktop, and asset loading.');
}finally{await browser.close()}

// Exercise the dedicated database on the same existing browser CI server.
await import('./test-light-lab-history-db-browser.mjs');
await import('./test-light-lab-source-browser.mjs');
