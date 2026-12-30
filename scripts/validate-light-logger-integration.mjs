import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const core=readFileSync(new URL('../site/public-route-patch/assets/thc-timeseries-core-v1.mjs',import.meta.url),'utf8');
for(const token of ['export function medianValue','export function timeSeriesStats','export function integrateTimeSeries','maxObservedGapMs']) assert.ok(core.includes(token),'time-series core missing '+token);

const html=readFileSync(new URL('../site/public-route-patch/ppfd-chart/index.html',import.meta.url),'utf8');
for(const token of [
  'id="light-logger"',
  'PAR / PPFD · 400–700 nm',
  'ePAR · 400–750 nm',
  'id="startLightAutoLog"',
  'id="exportLightLog"',
  'LIGHT_LOG_KEY=\'thc-light-lab-time-log-v1\'',
  'timeSeriesStats(rows',
  'quality=lightLogQuality(rows',
  'quality.estimatedRecordedSpanDose',
  'classifyLightLogRow(x)',
  'Repeat displayed estimate (not live)',
  'appendStoredLightLog(state,row)',
  'clearStoredLightLogBasis(state,basis)',
  'id="backupLightLogRaw"',
  'csvTable([',
  '/assets/vendor/uplot-1.6.32.min.js',
  '/assets/vendor/uplot-1.6.32.min.css',
  'measurement bases are kept separate',
  'It is not measured full-day DLI'
]) assert.ok(html.includes(token),'Light Lab logger integration missing '+token);
assert.match(html,/x=>x\.basis===logMeasurementType\.value/);
assert.match(html,/clearInterval\(lightAutoTimer\)/);
console.log('Light Lab logger integration ok');


// Run the actual saved-survey and history handlers against storage fixtures.
const {runInNewContext}=await import('node:vm');
const readSessions=html.match(/function readSessions\(\)\{[^\n]+\}/)?.[0];
assert.ok(readSessions);
{
 const saved=new Map([['legacy',[{id:'older'}]]]),writes=[];
 const context={STORAGE_KEY:'current',THC:{load:(key,fallback)=>saved.get(key==='thc-light-lab-surveys-v1'?'legacy':key)??fallback,save:(key,value)=>{writes.push(key);saved.set(key,value);return true}}};
 runInNewContext(readSessions,context);
 assert.equal(context.readSessions()[0].id,'older');
 assert.deepEqual(writes,['current']);
 saved.set('current',[]);
 assert.equal(context.readSessions().length,0,'Deleting the last survey must not resurrect legacy data');
 assert.deepEqual(writes,['current']);
}
function handler(name){
 const source=html.split('\n').find(line=>line.startsWith("$('"+name+"').addEventListener('click',"));
 assert.ok(source,'Missing '+name+' handler');
 return source;
}
{
 let callback,writes=0;
 const items=Array.from({length:25},(_,i)=>({id:'survey-'+i}));
 const sessionStatus={textContent:''};
 runInNewContext(handler('saveSession'),{$:()=>({addEventListener:(_,fn)=>{callback=fn}}),snapshot:()=>({id:'new'}),readSessions:()=>items,writeSessions:()=>{writes++;return true},sessionStatus});
 callback();
 assert.equal(items.length,25);assert.equal(writes,0);assert.match(sessionStatus.textContent,/no older survey was removed/);
}
{
 let callback,rendered=0,stopped=0,writeOk=false;
 const lightLogStatus={textContent:''},controls={startLightAutoLog:{disabled:true},stopLightAutoLog:{disabled:false}};
 const state={ok:true,raw:'original',records:[{basis:'ppfd'},{basis:'epar'}],readings:[{basis:'ppfd'},{basis:'epar'}]};
 const context={$:id=>id==='clearLightLog'?{addEventListener:(_,fn)=>{callback=fn}}:controls[id],logMeasurementType:{value:'ppfd'},readLightLogState:()=>state,clearStoredLightLogBasis:(input,basis)=>({ok:true,records:input.records.filter(x=>x.basis!==basis)}),confirm:()=>true,writeLightLog:(input,rows)=>{assert.equal(input,state);assert.equal(rows.length,1);assert.equal(rows[0].basis,'epar');if(!writeOk)lightLogStatus.textContent='Browser storage is unavailable; history was not changed.';return writeOk},renderLightLog:()=>{rendered++},lightAutoTimer:1,clearInterval:()=>{stopped++},lightLogStatus};
 runInNewContext(handler('clearLightLog'),context);
 callback();assert.equal(rendered,0);assert.match(lightLogStatus.textContent,/history was not changed/);
 writeOk=true;callback();assert.equal(rendered,1);assert.equal(stopped,1);assert.equal(context.lightAutoTimer,null);assert.equal(controls.startLightAutoLog.disabled,false);assert.equal(controls.stopLightAutoLog.disabled,true);
}
console.log('Survey migration, capacity protection and truthful history deletion tests passed.');
