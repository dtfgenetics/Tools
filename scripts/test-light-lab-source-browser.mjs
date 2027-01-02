import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const origin=process.env.PPFD_BROWSER_ORIGIN||'http://127.0.0.1:8765';
const chrome=process.env.CHROME_PATH||'/usr/bin/chromium';
const sources=[
  ['sun',[188,204,228],'Sunlight / daylight'],
  ['led-white',[214,210,198],'White LED'],
  ['red-blue',[176,26,196],'Red/blue LED'],
  ['hps',[230,136,24],'HPS'],
  ['cmh',[228,176,126],'CMH'],
  ['fluorescent',[150,196,168],'Fluorescent / T5']
];

function installSyntheticCamera(rgb){
  window.__sourceRgb=rgb;
  const canvas=document.createElement('canvas');
  canvas.width=320;canvas.height=240;
  const ctx=canvas.getContext('2d');
  const draw=()=>{
    const color=window.__sourceRgb||rgb;
    ctx.fillStyle='rgb('+color.join(',')+')';
    ctx.fillRect(0,0,320,240);
    requestAnimationFrame(draw);
  };
  draw();
  navigator.mediaDevices.getUserMedia=async()=>{
    const stream=canvas.captureStream(12);
    const track=stream.getVideoTracks()[0];
    track.getCapabilities=()=>({whiteBalanceMode:['manual','continuous'],exposureMode:['continuous','manual'],colorTemperature:{min:2800,max:6500},exposureTime:{min:1,max:1000},iso:{min:50,max:800}});
    const settings={deviceId:'synthetic-camera',exposureMode:'continuous',whiteBalanceMode:'continuous',exposureTime:80,iso:100,width:320,height:240};
    track.getSettings=()=>({...settings});
    track.applyConstraints=async constraints=>{
      const next=constraints?.advanced?.[0]||constraints||{};
      if(next.whiteBalanceMode)settings.whiteBalanceMode=next.whiteBalanceMode;
      if(next.exposureMode)settings.exposureMode=next.exposureMode;
    };
    return stream;
  };
}

const browser=await puppeteer.launch({
  executablePath:chrome,headless:true,
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-fake-ui-for-media-stream']
});
try{
  for(const width of [390,1280]){
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.setViewport({width,height:844,deviceScaleFactor:1});
    for(const [id,rgb,label] of sources){
      await page.evaluateOnNewDocument(installSyntheticCamera,rgb);
      await page.goto(origin+'/ppfd-chart/',{waitUntil:'networkidle2',timeout:30000});
      assert.equal(await page.$eval('#phoneCameraPreview',el=>el.srcObject),null);
      await page.click('#lightLabAllowCamera');
      await page.waitForFunction(expected=>document.querySelector('#lightLabDetectedSource').textContent.includes('Image color hint: '+expected),{timeout:15000},label);
      assert.equal(await page.$eval('#lightLabGrowerPpfd',el=>el.textContent),'—');
      assert.equal(await page.$eval('#lightLabGrowerDli',el=>el.textContent),'—');
      assert.equal(await page.$eval('#ppfd',el=>el.value),'');
      assert.equal(await page.$eval('#lightLabVerdict',el=>el.dataset.level),'');
      assert.equal(await page.$eval('#lightLabSourceOverride',el=>el.closest('#lightLabAdvanced')!==null),true);
      assert.equal(await page.$eval('#lightLabDetectedSource',el=>el.closest('#lightLabAdvanced')===null),true);
    }
    await page.click('#lightLabAdvanced > summary');
    await page.select('#lightLabSourceOverride','hps');
    await page.waitForFunction(()=>document.querySelector('#lightLabDetectedSource').textContent.includes('Image color hint: HPS'),{timeout:8000});
    await page.click('#meterSaveReading');
    assert.match(await page.$eval('#meterSaveStatus',e=>e.textContent),/valid|reading/i);
    assert.equal(await page.evaluate(()=>window.THC.load('thc-light-lab-time-log-v1',[]).length),0);
    await page.$eval('#ppfd',e=>{e.value='500';e.dispatchEvent(new Event('input',{bubbles:true}))});
    await page.evaluate(()=>window.__sourceRgb=[255,255,255]);
    await page.waitForFunction(()=>document.querySelector('#lightLabGrowerStatus').textContent.includes('clipped'));
    assert.equal(await page.$eval('#ppfd',el=>el.value),'500','Camera cannot overwrite a measured input');
    await page.click('#lightLabStopCamera');
    assert.equal(await page.$eval('#phoneCameraPreview',el=>el.srcObject),null);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'source meter overflows at '+width);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Automatic light-source detection passed at 390 and 1280 with synthetic camera frames.');
}finally{await browser.close()}
