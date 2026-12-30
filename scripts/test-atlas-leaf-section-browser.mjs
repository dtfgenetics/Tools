import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,relative,isAbsolute} from 'node:path';
import puppeteer from 'puppeteer-core';
const origin=process.env.ATLAS_BROWSER_ORIGIN||'http://127.0.0.1:8765';
const threeRoot=resolve('node_modules/three');
const prefix='https://cdn.jsdelivr.net/npm/three@0.180.0/';
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
// Touch emulation is a browser-level input check, not physical-device validation.
async function touchControl(page,selector){
 const el=await page.waitForSelector(selector,{visible:true,timeout:15000});
 await el.evaluate(node=>node.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
 const point=await el.evaluate(node=>{
  const r=node.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  const target=document.elementFromPoint(x,y);
  return {x,y,reachable:node===target||node.contains(target)};
 });
 assert.ok(point.reachable,'Touch control is obscured: '+selector);
 await page.touchscreen.tap(point.x,point.y);
}
try {
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  const context=await browser.createBrowserContext();
  const page=await context.newPage(),errors=[],requests=[];
  try{
   page.on('pageerror',e=>errors.push(e.message));
   await page.setViewport(viewport);
   await page.setCacheEnabled(false);
   await page.setRequestInterception(true);
   page.on('request',async req=>{
    const url=req.url();
    try{
     if(url.startsWith(prefix)){
      requests.push(url);
      const path=resolve(threeRoot,url.slice(prefix.length).split('?')[0]),rel=relative(threeRoot,path);
      if(rel.startsWith('..')||isAbsolute(rel))return await req.abort();
      return await req.respond({status:200,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:await readFile(path)});
     }
     if(url.startsWith(origin+'/')||url.startsWith('data:'))return await req.continue();
     return await req.abort();
    }catch(e){if(!req.isInterceptResolutionHandled())await req.abort();}
   });
   await page.goto(origin+'/atlas/anatomy-explorer/',{waitUntil:'networkidle2'});
   await page.waitForSelector('#leaf-tissue-controls button[data-tissue="palisade"]',{visible:true});
   // Copied links and open-in-new-tab must lead to the same state as an ordinary click.
   await page.click('#options button[data-id="leaf-module"]');
   assert.equal(new URL(page.url()).searchParams.get('organ'),'leaf-module');
   const tissueHref=await page.$eval('#scale-navigation [data-scale-level="tissue"]',a=>a.href);
   assert.equal(new URL(tissueHref).searchParams.get('organ'),'leaf-module','native scale link follows latest selected organ');
   assert.equal(new URL(tissueHref).hash,'#leaf-tissue');
   const fresh=await context.newPage();
   try{
    await fresh.goto(tissueHref,{waitUntil:'domcontentloaded'});
    assert.equal(await fresh.$eval('#options button[data-id="leaf-module"]',b=>b.getAttribute('aria-pressed')),'true','deep link preserves organ in a fresh tab');
    assert.equal(await fresh.$eval('#leaf-tissue',el=>el.hidden),false);
    assert.equal(await fresh.$eval('#cell-detail',el=>el.hidden),true);
   }finally{await fresh.close();}

   const pointerResults=await page.evaluate(async()=>{
    const src=document.querySelector('script[src*="leaf-section-viewer.mjs"]').src;
    const {createLeafTapTracker}=await import(src);
    const t=createLeafTapTracker(),e=(pointerId=1,x=0,y=0,isPrimary=true,button=0)=>({pointerId,clientX:x,clientY:y,isPrimary,button});
    const out=[];
    t.down(e());out.push(t.up(e()));
    t.down(e());t.down(e(2,0,0,false));out.push(t.up(e(2,0,0,false)),t.up(e()));
    t.down(e());out.push(t.up(e(2)));
    t.down(e());t.move(e(1,20));t.move(e());out.push(t.up(e()));
    t.down(e());t.cancel();out.push(t.up(e()));
    t.down(e(1,0,0,true,2));out.push(t.up(e()));
    t.down(e());out.push(t.up(e(1,3,4)));
    return out;
   });
   assert.deepEqual(pointerResults,[true,false,false,false,false,false,false,true],'tap, pinch, wrong pointer, drag-return, cancel, secondary button, and small motion');
   assert.equal(requests.length,0,'do not load Three.js before user interaction');
   await page.click('#leaf-tissue-controls button[data-tissue="palisade"]');
   assert.match(await page.$eval('#leaf-tissue-status',e=>e.textContent),/Palisade mesophyll/);
   await page.click('#leaf-3d-launch');
   await page.waitForSelector('#leaf-3d-host canvas',{visible:true,timeout:15000});
   assert.ok(requests.length>0,'load pinned Three.js on demand');
   assert.equal(await page.$eval('#leaf-3d-host',el=>el.dataset.tissueSolidCount),'6','six tissue regions have illustrative depth');
   assert.ok(Number(await page.$eval('#leaf-3d-host',el=>el.dataset.tissueBoundaryWalls))>=24,'boundary walls built');
   const canvas=await page.$('#leaf-3d-host canvas');
   const box=await canvas.boundingBox();assert.ok(box.width>100&&box.height>100);
   // At initial camera position, the center of the palisade is above canvas center.
   await page.evaluate(()=>document.querySelector('#leaf-3d-host canvas').scrollIntoView({block:'center'}));
   const rect=await canvas.boundingBox();
   await page.click('#leaf-tissue-controls button[data-tissue="cuticle"]');
   await page.evaluate(()=>document.querySelector('#leaf-3d-host canvas').scrollIntoView({block:'center'}));
   const b=await canvas.boundingBox();
   const yOffset=(.5-80/210)*3.2*210/440/(2*5.5*Math.tan(19*Math.PI/180))*b.height;
   await page.mouse.click(b.x+b.width/2,b.y+b.height/2-yOffset);
   assert.equal(await page.$eval('#leaf-tissue-controls button[data-tissue="palisade"]',e=>e.getAttribute('aria-pressed')),'true','mesh raycast updates existing tissue selection');
   const before=await canvas.screenshot();
   await page.click('#leaf-3d-focus');
   const after=await canvas.screenshot();
   assert.notDeepEqual(before,after,'isolation changes rendered geometry');
   // Keyboard selection updates the same inspector when isolation is enabled.
   await page.focus('#leaf-tissue-controls button[data-tissue="stoma"]');
   await page.keyboard.press('Enter');
   assert.match(await page.$eval('#leaf-tissue-status',e=>e.textContent),/Stoma/);
   assert.equal(await page.$eval('#leaf-tissue-controls button[data-tissue="stoma"]',e=>e.getAttribute('aria-pressed')),'true');
   // Cell picking uses the same tap tracker, with keyboard buttons as an equal path.
   await page.click('#cell-parts button[data-part="nucleus"]');
   await page.click('#cell-3d-launch');
   await page.waitForSelector('#cell-3d-host canvas',{visible:true,timeout:15000});
   await page.evaluate(()=>document.querySelector('#cell-3d-host canvas').scrollIntoView({block:'center'}));
   const detail=await page.$eval('#cell-3d-host',host=>({counts:JSON.parse(host.dataset.cellDetailCounts),fit:host.dataset.cellInitialFit}));
   assert.deepEqual(detail.counts,{nucleolus:1,thylakoid:24,cristae:2},'schematic organelle interiors present');
   assert.equal(detail.fit,'true','all eight model bounds corners initially fit the camera');
   console.log('Cell interior geometry: '+JSON.stringify(detail.counts)+'; fitted camera '+detail.fit);
   const cell=await page.$('#cell-3d-host canvas'),cb=await cell.boundingBox();
   assert.ok(cb.width>100&&cb.height>100);
   await page.mouse.click(cb.x+cb.width/2,cb.y+cb.height/2);
   assert.equal(await page.$eval('#cell-parts button[data-part="vacuole"]',e=>e.getAttribute('aria-pressed')),'true','center ray selects vacuole');
   await page.focus('#cell-parts button[data-part="nucleus"]');
   await page.keyboard.press('Enter');
   assert.equal(await page.$eval('#cell-parts button[data-part="nucleus"]',e=>e.getAttribute('aria-pressed')),'true','keyboard still selects nucleus');
   await page.click('#cell-focus');
   await page.evaluate(()=>document.querySelector('#cell-3d-host canvas').scrollIntoView({block:'center'}));
   const cf=await cell.boundingBox();
   await page.mouse.click(cf.x+cf.width/2,cf.y+cf.height/2);
   assert.equal(await page.$eval('#cell-parts button[data-part="nucleus"]',e=>e.getAttribute('aria-pressed')),'true','faded vacuole cannot steal focused selection');
   assert.deepEqual(errors,[]);
   console.log('Atlas interactive leaf section passed at '+viewport.width+'x'+viewport.height);
   // Qualify the actual whole-plant page, not just the detached mesh helper.
   // Headless audit mode intentionally skips WebGL unless explicitly requested.
   const floralResponses=[];
   page.on('response',response=>{
    if(response.url().startsWith(origin+'/atlas/atlas-flower-geometry.mjs?'))floralResponses.push(response.status());
   });
   await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
   const touch=viewport.width<500;
   await page.setViewport({...viewport,hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
   await page.goto(origin+'/atlas/?atlas3d=1',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>{
    const host=document.querySelector('[data-plant-3d]');
    return host?.dataset.renderState==='ready'&&host.dataset.controlsReady==='true';
   },{timeout:60000});
   const state=await page.$eval('[data-plant-3d]',host=>({
    generation:host.dataset.rendererGeneration,mode:host.dataset.modelMode,
    tier:host.dataset.qualityTier,veinBatches:Number(host.dataset.specimenVeinBatches),veinSegments:Number(host.dataset.specimenVeinSegments),leafletCount:Number(host.dataset.specimenLeafletCount),leafletVariety:JSON.parse(host.dataset.specimenLeafletVariety),
    petioles:Number(host.dataset.specimenAttachedPetioles),branches:Number(host.dataset.specimenAttachedBranches),attachmentGap:Number(host.dataset.specimenMaxAttachmentGap),
    azimuthSectors:Number(host.dataset.specimenAzimuthSectors),geometryAnchoredSystems:Number(host.dataset.specimenGeometryAnchoredSystems),
    contextualSystems:Number(host.dataset.specimenContextAnchoredSystems),anchorCoordinatesFinite:host.dataset.specimenAnchorCoordinatesFinite,
    lateralRoots:Number(host.dataset.specimenLateralRoots),fineRoots:Number(host.dataset.specimenFineRoots),thirdOrderRoots:Number(host.dataset.specimenThirdOrderRoots),rootAttachmentGap:Number(host.dataset.specimenRootAttachmentGap),
    reliefMaps:Number(host.dataset.specimenReliefMaps),reliefTexels:Number(host.dataset.specimenReliefTexels),reliefLinear:host.dataset.specimenReliefLinear,
    width:host.querySelector('canvas')?.width,height:host.querySelector('canvas')?.height
   }));
   assert.equal(state.generation,'v4','emergency V3 fallback is not a V4 pass');
   assert.equal(state.mode,'procedural-pbr');
   const expectedFans=state.tier==='mobile'?32:42;
   assert.equal(state.veinBatches,expectedFans,'one vein batch per fan leaf');
   assert.deepEqual(state.leafletVariety,[3,5,7,9],'botanically plausible varied compound leaves');
   assert.equal(state.leafletCount,state.tier==='mobile'?196:268,'expected modeled leaflet count');
   assert.equal(state.veinSegments,state.leafletCount*44,'all modeled leaflet vein segments retained');
   assert.equal(state.petioles,expectedFans,'all fan petioles attached');
   assert.equal(state.branches,14,'all lateral branches attached');
   assert.equal(state.azimuthSectors,8,'branches occupy every 45-degree sector');
   assert.equal(state.geometryAnchoredSystems,22,'22 visible targets use actual specimen geometry');
   assert.equal(state.contextualSystems,10,'10 internal or microscopic targets use explicit context');
   assert.equal(state.anchorCoordinatesFinite,'true','all mapped anchors finite and within specimen bounds');
   assert.equal(state.reliefMaps,4,'four shared botanical relief maps');
   assert.equal(state.reliefTexels,4*(state.tier==='mobile'?64:128)**2,'bounded texture budget');
   assert.equal(state.reliefLinear,'true','relief maps use non-color data');
   console.log('Botanical relief maps '+state.reliefMaps+', total texels '+state.reliefTexels+', linear data '+state.reliefLinear);
   const expectedLateralRoots=state.tier==='mobile'?14:22;
   const expectedFineRoots=expectedLateralRoots*(state.tier==='mobile'?4:6);
   assert.equal(state.lateralRoots,expectedLateralRoots,'lateral root count preserved');
   assert.equal(state.fineRoots,expectedFineRoots,'fine root count preserved');
   assert.equal(state.thirdOrderRoots,expectedFineRoots/2,'bounded third-order root detail');
   assert.ok(Number.isFinite(state.rootAttachmentGap)&&state.rootAttachmentGap<=1e-6,'root branch ring centers coincide with parent axes');
   console.log('Root hierarchy: '+state.lateralRoots+' lateral, '+state.fineRoots+' fine, '+state.thirdOrderRoots+' third-order; maximum attachment gap '+state.rootAttachmentGap);
   console.log('Radial branch sectors '+state.azimuthSectors+', geometry-anchored primary systems '+state.geometryAnchoredSystems);
   assert.ok(Number.isFinite(state.attachmentGap)&&state.attachmentGap<=1e-6,'Rendered junctions coincide with parent centerlines');
   console.log('Attached petioles '+state.petioles+', branches '+state.branches+', maximum gap '+state.attachmentGap);
   console.log('Vein batches '+state.veinBatches+', retained segments '+state.veinSegments+' at '+viewport.width+'x'+viewport.height);
   assert.ok(state.width>0&&state.height>0,'whole-plant canvas has a drawing buffer');
   // Resource timing confirms the renderer requested the exact helper before
   // the explicit import probe. A cache revalidation (304) is also legitimate.
   const floralEntry=await page.evaluate(()=>performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/atlas/atlas-flower-geometry.mjs')?.name||null);
   assert.ok(floralEntry,'renderer requested floral geometry before the probe');
   const expectedFloralUrl=origin+'/atlas/atlas-flower-geometry.mjs?v=1';
   assert.equal(floralEntry,expectedFloralUrl,'renderer uses the versioned floral helper');
   const floralMesh=await page.evaluate(async url=>{
    const {buildBractSurface}=await import(url);
    const mesh=buildBractSurface(6,8);
    return {vertices:mesh.positions.length/3,triangles:mesh.indices.length/3,tip:mesh.tip};
   },floralEntry);
   assert.deepEqual(floralMesh,{vertices:42,triangles:80,tip:41});
   assert.ok(floralResponses.every(status=>status===200||status===304), 'observed floral responses must be successful: '+JSON.stringify(floralResponses));
   for(const id of ['flower-anatomy','trichomes-resin','root-system']){
    const selector='[data-plant-focus="'+id+'"]';
    if(touch) await touchControl(page,selector);
    else await page.click(selector);
    await page.waitForFunction(value=>document.querySelector('[data-plant-3d]').dataset.plantInspection===value,{timeout:10000},id);
   }
   // Exercise the real selection-to-tissue journey, then return with selection restored.
   if(touch)await touchControl(page,'[data-plant-focus="leaf-module"]');else await page.click('[data-plant-focus="leaf-module"]');
   await page.waitForSelector('[data-atlas-deeper]:not([hidden])',{visible:true});
   const deeper=await page.$eval('[data-atlas-deeper]',a=>a.href);
   assert.equal(new URL(deeper).searchParams.get('from'),'leaf-module');
   if(touch)await touchControl(page,'[data-atlas-deeper]');else await page.click('[data-atlas-deeper]');
   await page.waitForSelector('#leaf-tissue-controls button[data-tissue="palisade"]',{visible:true});
   assert.equal(new URL(page.url()).searchParams.get('level'),'tissue');
   assert.match(await page.$eval('#scale-context',e=>e.textContent),/Leaf tissue view/);
   if(touch)await touchControl(page,'#leaf-tissue-controls button[data-tissue="palisade"]');else await page.click('#leaf-tissue-controls button[data-tissue="palisade"]');
   assert.match(await page.$eval('#leaf-tissue-status',e=>e.textContent),/Palisade mesophyll/);
   assert.equal(await page.$eval('#organ-workspace',el=>el.hidden),true,'deep tissue view avoids the redundant whole-plant diagram');
   assert.equal(await page.$eval('#cell-detail',el=>el.hidden),true,'only the active scale is visible');
   assert.equal(new URL(await page.$eval('#scale-next-cell',a=>a.href)).searchParams.get('level'),'cell','native link retains valid deeper-view destination');
   if(touch)await touchControl(page,'#leaf-3d-launch');else await page.click('#leaf-3d-launch');
   await page.waitForSelector('#leaf-3d-host canvas',{visible:true,timeout:15000});
   const leafBuffer=await page.$eval('#leaf-3d-host canvas',el=>({width:el.width,height:el.height}));
   assert.ok(leafBuffer.width>100&&leafBuffer.height>100,'leaf viewer has a usable initial buffer');
   if(touch)await touchControl(page,'#scale-next-cell');else await page.click('#scale-next-cell');
   await page.waitForFunction(()=>new URL(location.href).searchParams.get('level')==='cell'&&!document.querySelector('#cell-detail').hidden,{timeout:10000});
   assert.equal(new URL(page.url()).searchParams.get('level'),'cell');
   assert.equal(await page.$eval('#leaf-tissue',el=>el.hidden),true);
   assert.equal(await page.$eval('#cell-detail',el=>el.hidden),false);
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   assert.deepEqual(await page.$eval('#leaf-3d-host canvas',el=>({width:el.width,height:el.height})),leafBuffer,'hidden leaf retains its drawing buffer');
   if(touch)await touchControl(page,'#cell-3d-launch');else await page.click('#cell-3d-launch');
   await page.waitForSelector('#cell-3d-host canvas',{visible:true,timeout:15000});
   if(touch)await touchControl(page,'#cell-parts button[data-part="chloroplast"]');else await page.click('#cell-parts button[data-part="chloroplast"]');
   assert.match(await page.$eval('#cell-status',el=>el.textContent),/Chloroplast/);
   const cellBuffer=await page.$eval('#cell-3d-host canvas',el=>({width:el.width,height:el.height}));
   assert.ok(cellBuffer.width>100&&cellBuffer.height>100,'cell viewer has a usable initial buffer');
   if(touch)await touchControl(page,'#scale-back-tissue');else await page.click('#scale-back-tissue');
   await page.waitForFunction(()=>new URL(location.href).searchParams.get('level')==='tissue'&&!document.querySelector('#leaf-tissue').hidden,{timeout:10000});
   assert.equal(new URL(page.url()).searchParams.get('level'),'tissue');
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   assert.deepEqual(await page.$eval('#cell-3d-host canvas',el=>({width:el.width,height:el.height})),cellBuffer,'hidden cell retains its drawing buffer');
   assert.deepEqual(await page.$eval('#leaf-3d-host canvas',el=>({width:el.width,height:el.height})),leafBuffer,'restored leaf retains its drawing buffer');
   assert.equal(await page.$eval('#leaf-tissue-controls button[data-tissue="palisade"]',el=>el.getAttribute('aria-pressed')),'true','tissue selection preserved across scales');
   await page.goBack({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>!document.querySelector('#cell-detail').hidden);
   await page.goForward({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>!document.querySelector('#leaf-tissue').hidden);
   console.log('Focused tissue → cell → preserved tissue selection and history passed at '+viewport.width+'x'+viewport.height);
   if(touch)await touchControl(page,'#return-to-plant');else await page.click('#return-to-plant');
   await page.waitForFunction(()=>document.querySelector('[data-plant-3d]')?.dataset.plantInspection==='leaf-module',{timeout:20000});
   console.log('Whole plant → leaf tissue → restored plant selection passed at '+viewport.width+'x'+viewport.height);
   // Match a real user-visible tap target; sticky navigation and labels must
   // not cover the reset control. Scroll into the viewport center first.
   const reset=await page.$('[data-plant-reset]');
   assert.ok(reset,'reset control exists');
   await reset.evaluate(button=>button.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
   const hit=await reset.evaluate(button=>{
    const r=button.getBoundingClientRect(),target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return {reachable:button===target||button.contains(target),target:target?.className?.toString(),width:r.width,height:r.height};
   });
   assert.ok(hit.reachable,'reset control is obscured: '+JSON.stringify(hit));
   assert.ok(hit.height>=44,'reset control retains a touch-sized target');
   if(touch) await touchControl(page,'[data-plant-reset]');
   else await reset.click();
   await page.waitForFunction(()=>document.querySelector('[data-plant-3d]').dataset.plantInspection==='whole',{timeout:10000});
   assert.equal(await page.$eval('[data-plant-3d]',host=>host.dataset.isolation),'off','reset clears isolation');
   assert.equal(await page.$eval('[data-plant-anatomy-label]',label=>label.hidden),true,'reset hides selected anatomy label');
   assert.deepEqual(errors,[],'no uncaught errors in leaf, cell or whole-plant rendering');
   console.log('Whole-plant V4.2.11 rendering and floral focus passed at '+viewport.width+'x'+viewport.height+(touch?' with touch input':' with mouse input'));
   if(touch){
    await page.goto(origin+'/atlas/anatomy-explorer/',{waitUntil:'networkidle2'});
    await touchControl(page,'#leaf-tissue-controls button[data-tissue="palisade"]');
    assert.match(await page.$eval('#leaf-tissue-status',e=>e.textContent),/Palisade mesophyll/);
    await touchControl(page,'#leaf-3d-launch');
    await page.waitForSelector('#leaf-3d-host canvas',{visible:true,timeout:15000});
    await touchControl(page,'#cell-parts button[data-part="nucleus"]');
    assert.equal(await page.$eval('#cell-parts button[data-part="nucleus"]',e=>e.getAttribute('aria-pressed')),'true');
    await touchControl(page,'#cell-3d-launch');
    await page.waitForSelector('#cell-3d-host canvas',{visible:true,timeout:15000});
    assert.deepEqual(errors,[],'no uncaught errors during touch-emulated inspection');
    console.log('Touch-emulated leaf and cell inspection passed at 390x844');
   }

  } finally {await context.close();}
 }
 const page=await browser.newPage();
 try{
  await page.setRequestInterception(true);
  page.on('request',req=>req.url().startsWith(origin+'/')?req.continue():req.abort());
  await page.goto(origin+'/atlas/anatomy-explorer/',{waitUntil:'networkidle2'});
  await page.click('#leaf-3d-launch');
  await page.waitForFunction(()=>document.querySelector('#leaf-3d-host').textContent.includes('3D unavailable'));
  assert.equal(await page.$eval('#leaf-3d-launch',e=>e.disabled),false);
  await page.click('#leaf-tissue-controls button[data-tissue="stoma"]');
  assert.match(await page.$eval('#leaf-tissue-status',e=>e.textContent),/Stoma/);
  console.log('Atlas fallback passed with pinned Three.js CDN blocked');
 }finally{await page.close();}
}finally{await browser.close();}
