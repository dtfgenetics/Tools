import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const origin = process.env.TOOLS_TEST_ORIGIN || 'http://127.0.0.1:8765';
const cases = [
  {route:'substrate-calculator', values:{pots:10,size:5,unit:'l',fill:100,overage:10,a:70,b:30,cPct:0,bag:20}, results:{subOut:/50\.0 L filled media.*55\.0 L purchase target.*3 whole bags/s}},
  {route:'substrate-calculator', values:{}, fieldResults:{pots:'',size:''}, disabledButtons:{saveSubstrate:true,saveSubstrateGrowLens:true}, results:{subOut:/Enter your container count and size/}},
  {route:'substrate-calculator', values:{pots:5}, disabledButtons:{saveSubstrate:true}, results:{subOut:/Enter the size of each container/}},
  {route:'substrate-calculator', values:{pots:5,size:20,unit:'l',fill:100,overage:10,bag:10,bagCost:8}, disabledButtons:{saveSubstrate:false}, results:{subOut:/110\.0 L purchase target.*11 whole bags.*estimated bag cost 88\.00/s}},
  {route:'substrate-calculator', values:{pots:5,size:20.01,unit:'l',fill:100,overage:10,bag:10,bagCost:8}, results:{subOut:/12 whole bags.*estimated bag cost 96\.00/s}},
  {route:'substrate-calculator', values:{pots:5,size:20,unit:'l',a:70,b:30,cPct:''}, disabledButtons:{saveSubstrate:true,saveSubstrateGrowLens:true}, results:{subOut:/Check substrate plan inputs.*must total exactly 100%/s}},
  {route:'co2-ventilation', values:{}, fieldResults:{len:'',wid:'',hei:'',cfm:'',delivery:''}, disabledButtons:{saveVent:true,saveVentGrowLens:true}, results:{airOut:/Enter your room dimensions/}},
  {route:'co2-ventilation', values:{len:10,wid:10,hei:10,cfm:100}, disabledButtons:{saveVent:true,saveVentGrowLens:true}, results:{airOut:/Enter your room dimensions/}},
  {route:'co2-ventilation', values:{len:10,wid:10,hei:10,cfm:100,delivery:80,targetAch:6}, disabledButtons:{saveVent:false,saveVentGrowLens:false}, results:{airOut:/1,?000 ft³ room volume.*80\.0 estimated delivered CFM.*4\.8 theoretical air changes/s,targetOut:/100\.0 delivered CFM required/}},
  {route:'co2-ventilation', values:{len:10,wid:10,hei:10,cfm:0,delivery:100}, disabledButtons:{saveVent:false,saveVentGrowLens:false}, results:{airOut:/No air exchange at zero delivered airflow/}},
  {route:'photoperiod-planner', values:{lightHours:10,lightPpfd:500,dawnRamp:60,duskRamp:60}, results:{photoOut:/9\.00 full-output-equivalent hours.*16\.2 mol/s}},
  {route:'photoperiod-planner', values:{lightHours:'',lightPpfd:500}, results:{photoOut:/Enter a valid lighting schedule/}},
  {route:'photoperiod-planner', values:{dawnRamp:-1}, results:{photoOut:/Enter a valid lighting schedule/}},
  {route:'unit-converter', values:{c:100}, fieldResults:{f:212}, results:{}},
  {route:'unit-converter', values:{f:32}, fieldResults:{c:0}, results:{}},
  {route:'unit-converter', values:{c:-274}, fieldResults:{f:''}, results:{}},
  {route:'plant-growth-tracker', values:{h1:10,h2:20,gdays:5,nodes1:2,nodes2:7}, results:{growthOut:/2\.00 cm\/day.*1\.00 nodes\/day/s}},
  {route:'plant-growth-tracker', values:{h1:'',h2:20,gdays:5,nodes1:2,nodes2:7}, results:{growthOut:/Enter a valid growth interval/}},
  {route:'ph-meter', values:{bufferObserved:7.15}, results:{bufferCheckOut:/\+0\.15 pH/}},
  {route:'tds-meter', values:{ec:2,ppm:1250}, results:{tdsout:/\b1000\b/,ecout:/2\.50 mS\/cm/}},
  {route:'ppfd-chart', values:{ppfd:500,hours:10}, results:{readingOut:/^500 .* PPFD\s+18\.0 mol.*DLI \(estimated for steady light\)$/s,firstReadingGuide:/meter reading.*measure with the phone.*cannot provide calibrated PPFD/}},
  {route:'ppfd-chart', values:{ppfd:0,hours:12}, results:{readingOut:/^0 .* PPFD\s+0\.0 mol.*estimated for steady light/s}},
  {route:'dilution-calculator', values:{c1:100,c2:25,v2:10}, results:{dilOut:/2\.500 .*stock/,diluentOut:/7\.500 .*diluent/}},
  {route:'dew-point', values:{air:20,rh:100,surface:18}, results:{dewOut:/20\.0 °C dew point.*Condensation physically possible now/s}},
  {route:'root-zone-temperature', values:{rzt:20,rat:24,solutionT:22}, results:{rootOut:/Root-air difference -4\.0 °C.*irrigation-root difference 2\.0 °C/s}},
];

const browser = await puppeteer.launch({
  executablePath:process.env.CHROME_PATH || '/usr/bin/chromium',
  headless:true,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const failures = [];
  // Exercise a real tool save, not just a mocked storage adapter. Verify
  // corrupt shared data survives while the independently saved plan remains usable.
  for (const width of [1280,390]) {
    const context=await browser.createBrowserContext();
    try{
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.setViewport({width,height:844});
      await page.setCacheEnabled(false);
      const response=await page.goto(origin+'/co2-ventilation/',{waitUntil:'load',timeout:15000});
      assert.equal(response?.status(),200);
      const sharedKey='thc-cultivation-data-v1';
      await page.evaluate(key=>{
        localStorage.setItem(key,'{damaged');
        for(const [id,value] of Object.entries({len:10,wid:10,hei:10,cfm:100,delivery:100,targetAch:6})){
          const el=document.getElementById(id);
          el.value=String(value);
          el.dispatchEvent(new Event('input',{bubbles:true}));
        }
      },sharedKey);
      await page.waitForFunction(()=>!document.getElementById('saveVent').disabled);
      await page.click('#saveVent');
      await page.waitForSelector('#thc-cultivation-history-warning',{visible:true});
      const warning=await page.$eval('#thc-cultivation-history-warning',el=>({role:el.getAttribute('role'),text:el.textContent}));
      assert.equal(warning.role,'alert');
      assert.match(warning.text,/Shared history was not saved/);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),sharedKey),'{damaged');
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('thc-ventilation-plans-v1')).length),1);
      assert.ok(await page.$('#ventRows [data-load]'),'local plan remains usable');
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log('Ventilation at '+width+'px: corrupt shared history preserved, local save rendered, alert visible');
    }catch(error){
      failures.push(new Error('Shared history failure at '+width+'px: '+error.message,{cause:error}));
    }finally{await context.close()}
  }
  for (const width of [1280,390]) {
    // Restore two equivalent dimensional rates in different units; missing optional readings must remain absent.
    const growthPage=await browser.newPage();
    try {
      await growthPage.setViewport({width,height:844});
      await growthPage.goto(origin+'/plant-growth-tracker/',{waitUntil:'load',timeout:15000});
      await growthPage.evaluate(()=>{
        const common={plantId:'Regression plant',stage:'Vegetative',d:1,n1:1,n2:2,c1:null,c2:null};
        localStorage.setItem('thc-plant-growth-history-v1',JSON.stringify([
          {...common,id:'metric',at:'2026-01-01T00:00:00Z',a:10,b:12.54,u:'cm'},
          {...common,id:'imperial',at:'2026-01-02T00:00:00Z',a:4,b:5,u:'in'}
        ]));
      });
      await growthPage.reload({waitUntil:'load',timeout:15000});
      await growthPage.waitForFunction(()=>document.querySelector('#avgHeightRate')?.innerText==='2.54');
      assert.equal(await growthPage.$eval('#latestHeightRate',el=>el.innerText),'2.54');
      assert.match(await growthPage.$eval('#heightRateDelta',el=>el.innerText),/^[-+]?0\.00$/);
      assert.equal(await growthPage.$eval('#avgCanopyRate',el=>el.innerText),'—');
      console.log('plant-growth-tracker at '+width+'px: mixed-unit history checks passed');
    } catch(error) {
      failures.push(new Error('plant-growth-tracker mixed-unit history at '+width+'px: '+error.message,{cause:error}));
    } finally {
      await growthPage.evaluate(()=>localStorage.removeItem('thc-plant-growth-history-v1')).catch(()=>{});
      await growthPage.close();
    }
    for (const {route,values,results,fieldResults={},disabledButtons={}} of cases) {
      const page = await browser.newPage();
      try {
        await page.setViewport({width,height:844});
        // Each viewport must exercise a fresh document response from the fixture server.
        await page.setCacheEnabled(false);
        const response = await page.goto(origin+'/'+route+'/',{waitUntil:'load',timeout:15000});
        assert.equal(response?.status(),200);
        await page.evaluate(entries => {
          for (const [id,value] of entries) {
            const input = document.getElementById(id);
            if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) throw new Error('Missing input: '+id);
            input.value = String(value);
            input.dispatchEvent(new Event('input',{bubbles:true}));
            input.dispatchEvent(new Event('change',{bubbles:true}));
          }
        }, Object.entries(values));
        if (route === 'ppfd-chart') await page.$eval('#lightLabAdvanced', el => { el.open = true; });
        for (const [id,expected] of Object.entries(results)) {
          const actual = await page.$eval('#'+id, el=>el.innerText);
          assert.match(actual,expected,route+' result '+id+' got '+actual);
        }
        for (const [id,expected] of Object.entries(fieldResults)) {
          const actual=await page.$eval('#'+id, el=>el.value);
          assert.equal(actual,String(expected),route+' field '+id);
        }
        for (const [id,expected] of Object.entries(disabledButtons)) {
          const actual=await page.$eval('#'+id, el=>el.disabled);
          assert.equal(actual,expected,route+' control '+id);
        }
        if (route === "co2-ventilation") assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),"Ventilation must not overflow the viewport");
        console.log(route+' at '+width+'px: known-answer checks passed');
      } catch (error) {
        failures.push(new Error(route+' at '+width+'px: '+error.message,{cause:error}));
      } finally {
        await page.close();
      }
    }
  }
  for (const width of [320,375,390,768,1280]) {
    const page = await browser.newPage();
    try {
      await page.setViewport({width,height:844});
      await page.setCacheEnabled(false);
      const response = await page.goto(origin+'/atlas/anatomy-explorer/?organ=leaf-module',{waitUntil:'load',timeout:15000});
      assert.equal(response?.status(),200);
      const ids=['root-system','stem-vascular','nodes-branching','leaf-module','flower-anatomy','trichomes-resin','apical-meristem'];
      async function selected(id) {
        assert.equal(await page.$eval('.organ[aria-pressed="true"]',el=>el.id),id);
        assert.equal(await page.$eval('#options button[aria-pressed="true"]',el=>el.dataset.id),id);
        assert.equal(new URL(page.url()).searchParams.get('organ'),id);
        assert.equal(await page.$$eval('.organ.active',els=>els.length),1);
      }
      await selected('leaf-module');
      assert.equal(await page.$$eval('#options button',els=>els.length),7);
      for (const id of ids) {
        await page.click('#options button[data-id="'+id+'"]');
        await selected(id);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'horizontal overflow for '+id);
      }
      for (const id of ids) {
        await page.$eval('#'+id,el=>el.focus());
        assert.equal(await page.evaluate(()=>document.activeElement?.id),id);
        await page.keyboard.press('Space');
        await selected(id);
      }
      await page.$eval('#root-system',el=>el.focus());
      assert.equal(await page.evaluate(()=>document.activeElement?.id),'root-system');
      await page.keyboard.press('Enter');
      await selected('root-system');
      await page.$eval('.diagram svg',el=>el.scrollIntoView({block:'center'}));
      const point=await page.$eval('.diagram svg',svg=>{
        const p=svg.createSVGPoint();p.x=280;p.y=358;
        const q=p.matrixTransform(svg.getScreenCTM());return {x:q.x,y:q.y};
      });
      await page.mouse.click(point.x,point.y);
      await selected('nodes-branching');
      await page.reload({waitUntil:'load'});
      await selected('nodes-branching');
      console.log('anatomy explorer at '+width+'px: selection and layout checks passed');
    } catch(error) {
      failures.push(new Error('anatomy explorer at '+width+'px: '+error.message,{cause:error}));
    } finally {
      await page.close();
    }
  }
  // Exercise the actual V4 WebGL renderer, not the automatic text audit mode.
  // SwiftShader provides a reproducible graphics context on headless CI.
  for (const width of [1280,390]) {
    const page = await browser.newPage();
    try {
      await page.setViewport({width,height:844,isMobile:width<500,hasTouch:width<500});
      // Require an independent document response at each viewport, not a cached 304.
      await page.setCacheEnabled(false);
      await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
      const atlasDiagnostics = [];
      page.on('pageerror', error => atlasDiagnostics.push(error.message));
      page.on('console', message => { if (message.type() === 'error') atlasDiagnostics.push(message.text()); });
      page.on('requestfailed', request => atlasDiagnostics.push(`${request.url()}: ${request.failure()?.errorText}`));
      const response = await page.goto(origin+'/atlas/?atlas3d=1',{waitUntil:'domcontentloaded',timeout:30000});
      assert.equal(response?.status(),200);
      try {
        await page.waitForFunction(()=> {
          const host=document.querySelector('[data-plant-3d]');
          return host?.dataset.rendererGeneration==='v4' && host.dataset.renderState==='ready' && host.dataset.controlsReady==='true';
        },{timeout:60000});
      } catch (error) {
        const state = await page.evaluate(() => ({ renderer: {...document.querySelector('[data-plant-3d]')?.dataset}, status: document.querySelector('[data-plant-model-status]')?.textContent, fallback: document.querySelector('[data-plant-fallback]')?.textContent?.trim() }));
        throw new Error(`Atlas initialization failed: ${JSON.stringify(state)}; browser diagnostics: ${JSON.stringify(atlasDiagnostics)}`, {cause:error});
      }
      const canvas='[data-plant-canvas]';
      assert.ok(await page.$eval(canvas,el=>el.width>0 && el.height>0),'renderer must allocate a drawing buffer');
      for(const id of ['root-system','leaf-module','flower-anatomy','trichomes-resin']){
        await page.click('[data-plant-focus="'+id+'"]');
        await page.waitForFunction(id=>document.querySelector('[data-plant-3d]')?.dataset.plantInspection===id,{},id);
        assert.ok(await page.$eval('[data-inspector-title]',el=>el.textContent.trim().length>0));
        assert.match(await page.$eval('[data-inspector-link]',el=>el.getAttribute('href')), /^\/atlas\//);
      }
      await page.focus(canvas);
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('+');
      await page.keyboard.press('-');
      await page.keyboard.press('Home');
      await page.waitForFunction(()=>document.querySelector('[data-plant-3d]')?.dataset.plantInspection==='whole');
      assert.equal(await page.$eval('[data-plant-3d]',el=>el.dataset.renderState),'ready');
      console.log('Plant Atlas V4 at '+width+'px: initialization, anatomy selection and reset passed');
    } catch(error) {
      failures.push(new Error('Plant Atlas V4 at '+width+'px: '+error.message,{cause:error}));
    } finally {
      await page.close();
    }
  }
  if (failures.length) {
    // Surface each failure as a CI annotation so the reason is visible
    // without downloading the full job log.
    for (const failure of failures) console.error('::error::' + failure.message.replaceAll('\n',' '));
    throw new AggregateError(failures,failures.map(x=>x.message).join('\n'));
  }
} finally {
  await browser.close();
}
