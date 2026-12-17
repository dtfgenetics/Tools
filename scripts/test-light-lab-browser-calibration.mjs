import assert from 'node:assert/strict';
import {buildBrowserLuxProfile,estimateBrowserLuxPpfd} from '../site/public-route-patch/assets/thc-light-lab-browser-calibration-v1.mjs';
function runChecks(assert,build,evaluate){
 const context={localDeviceId:'fixture-phone',sensorId:'ambient',browserBuild:'test',diffuserId:'none',spectrumId:'fixture-white',geometryId:'plane-a',referenceInstrument:'fixture-meter',referenceCalibrationId:'fixture-cal',method:'ambient-lux@1'};
 const row=(id,lux,reference,phase='fit',session='fit-a')=>({id:String(id),session,context:{...context},sameSetupConfirmed:true,phase,reference,samples:Array.from({length:5},(_,i)=>({timeMs:id*3000+i*300,lux}))});
 const corpus={schema:'thc-browser-lux-corpus@1',context,captures:[row(1,1000,100),row(2,2000,200),row(3,3000,300),...[1200,1500,1800,2200,2800].map((v,i)=>row(i+4,v,v/10,'holdout','test-b'))]};
 const p=build(corpus);
 assert(p?.screeningPassed===true);assert(p.holdout.mape===0);assert(p.holdout.count===5);
 const fresh=row(9,2500,0,'fit','new-capture');
 assert(evaluate(corpus,fresh)?.value===250);
 assert(p.holdout.minimumSignal===1200);
 assert(p.holdout.maximumSignal===2800);
 assert(evaluate(corpus,row(9,1200,0,'fit','new-capture'))?.value===120);
 assert(evaluate(corpus,row(9,2800,0,'fit','new-capture'))?.value===280);
 for(const lux of [1000,1199,2801,3000])assert(evaluate(corpus,row(9,lux,0,'fit','new-capture'))===null);
 // Recompute the admitted range from the original samples, not caller flags.
 const narrow={...corpus,captures:corpus.captures.map((c,i)=>i===7?row(8,2600,260,'holdout','test-b'):c)};
 assert(build(narrow).holdout.maximumSignal===2600);
 assert(evaluate(narrow,row(9,2700,0,'fit','new-capture'))===null);
 assert(evaluate(corpus,row(9,3500,0,'fit','new-capture'))===null);
 assert(evaluate(corpus,{...fresh,context:{...context,spectrumId:'different'}})===null);
 assert(evaluate(corpus,{...fresh,context:{...context,method:'camera'}})===null);
 assert(evaluate(corpus,{...fresh,session:'fit-a'})===null);
 assert(evaluate(corpus,{...fresh,id:'1'})===null);
 assert(evaluate(corpus,{...fresh,sameSetupConfirmed:false})===null);
 assert(evaluate(corpus,{...fresh,samples:fresh.samples.map((s,i)=>i===3?{...s,lux:5000}:s)})===null);
 assert(evaluate(corpus,{...fresh,samples:fresh.samples.map(s=>({...s,timeMs:s.timeMs-3000}))})===null);
 const edit=(i,patch)=>({...corpus,captures:corpus.captures.map((c,j)=>i===j?{...c,...patch}:c)});
 assert(build(edit(3,{session:'fit-a'}))===null);
 assert(build(edit(3,{id:'1'}))===null);
 assert(build(edit(1,{reference:50}))===null);
 assert(build(edit(3,{reference:500})).screeningPassed===false);
 assert(evaluate(edit(3,{reference:500}),fresh)===null);
 assert(build({...corpus,captures:corpus.captures.slice(0,7)})===null);
 assert(build(edit(1,{context:{...context,geometryId:'other'}}))===null);
 assert(build(edit(3,{phase:'fit'}))===null);
 assert(build(edit(1,{samples:corpus.captures[1].samples.map(s=>({...s,lux:0}))}))===null);
}
let count=0;runChecks(x=>{assert.ok(x,'assertion '+(count+1));count++},buildBrowserLuxProfile,estimateBrowserLuxPpfd);console.log(count+' browser calibration assertions passed');
