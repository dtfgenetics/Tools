import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const origin=process.env.PPFD_BROWSER_ORIGIN||'http://127.0.0.1:8765';
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/ppfd-chart/',{waitUntil:'networkidle2'});
 const checks=await page.evaluate(async()=>{
  const {openLightHistory,normalizeHistoryReading}=await import('/assets/thc-light-lab-history-db-v1.mjs');
  const name='thc-history-test-'+crypto.randomUUID();
  let count=0,db=null;
  const check=(condition,label)=>{if(!condition)throw Error(label);count++};
  const rejects=async fn=>{let ok=false;try{await fn()}catch{ok=true}check(ok,'Expected rejection')};
  const row=(id,value=500,basis='ppfd',at='2026-01-01T12:00:00.000Z')=>({id,value,basis,at,note:'test',method:'estimate',source:'manual'});
  try{
   check(normalizeHistoryReading(row('zero',0)).value===0,'zero retained');
   check(normalizeHistoryReading(row('numeric','500')).value===500,'legacy numeric string');
   for(const value of [null,false,'',NaN,Infinity,-1,3001,[],{}])check(normalizeHistoryReading(row('bad',value))===null,'bad value rejected');
   check(normalizeHistoryReading(row('bad',1,'lux'))===null,'unsupported basis');
   db=await openLightHistory(indexedDB,name);
   check((await db.append(row('a'))).inserted,'first append');
   check(!(await db.append(row('a'))).inserted,'idempotent append');
   await rejects(()=>db.append(row('a',501)));
   await rejects(()=>db.importLegacy([row('b'),row('a',999)]));
   check((await db.list({basis:'ppfd'})).length===1,'rollback of partial migration');
   const imported=await db.importLegacy([row('b',100,'epar'),row('c',200,'ppfd','2026-01-02T12:00:00.000Z'),row('bad',-1),row('a')]);
   check(imported.inserted===2&&imported.rejected===1,'migration counts');
   check((await db.list({basis:'epar'})).length===1,'basis separated');
   check((await db.list({basis:'ppfd',limit:1}))[0].id==='c','latest reading query');
   await db.remove('b');
   db.close();db=await openLightHistory(indexedDB,name);
   check((await db.list({basis:'ppfd'})).length===2,'persistent after reopen');
   check((await db.importLegacy([row('b',100,'epar')])).alreadyImported,'migration marker persisted');
   check((await db.list({basis:'epar'})).length===0,'deleted reading not resurrected');
   await Promise.all([db.append(row('parallel-1')),db.append(row('parallel-2'))]);
   check((await db.list({basis:'ppfd'})).length===4,'concurrent writes retained');
   await rejects(()=>db.list({basis:'lux'}));
   await rejects(()=>db.importLegacy(Array.from({length:2001},(_,i)=>row(String(i)))));
   return count;
  }finally{
   db?.close();
   await new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=resolve;r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('test database blocked'))});
  }
 });
 assert.equal(checks,26);
 assert.deepEqual(errors,[]);
 console.log(checks+' IndexedDB browser assertions passed');
}finally{await browser.close()}
