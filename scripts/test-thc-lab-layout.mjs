import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import puppeteer from 'puppeteer-core';
const html=readFileSync('site/public-route-patch/tools/index.html','utf8');
const browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox']});
try {
 for(const width of [320,390,768,1440]){
  for(const shared of [false,true]){
   const page=await browser.newPage();
   const errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await page.setViewport({width,height:900});
   await page.setContent(shared?html.replace(/<header class="lab-nav[\s\S]*?<\/header>/,'<header>DTF Genetics</header>'):html);
   const result=await page.evaluate(async()=>{
    const grid=document.querySelector('.lab-grid');
    const url=getComputedStyle(grid.querySelector('i')).backgroundImage.slice(5,-2);
    const img=new Image();img.src=url;await img.decode();
    return [document.documentElement.scrollWidth,grid.children.length,getComputedStyle(grid).gridTemplateColumns.split(' ').length,img.naturalWidth];
   });
   console.log({width,shared,result});
   assert.deepEqual(result,[width,6,width>980?3:2,1254]);
   if(!shared&&width<981){
    await page.click('#lab-menu');
    assert(await page.$eval('#lab-nav',e=>e.offsetHeight>0));
    await page.keyboard.press('Escape');
   }
   await page.click('a[href="#atlases"]');
   assert(await page.$eval('#atlases',e=>e.open));
   await page.type('#lab-query input','VPD');
   await page.keyboard.press('Enter');
   assert(await page.$eval('#directory',e=>e.open));
   assert.equal(await page.$eval('#toolSearchBest',e=>e.getAttribute('href')),'/vpd-chart/');
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }
}finally{await browser.close()}
