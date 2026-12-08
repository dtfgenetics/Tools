import assert from 'node:assert/strict';
import {mountLightLabNavigation,viewForHash} from '../site/public-route-patch/assets/thc-light-lab-navigation-v1.mjs';

const views=['meter','map','history','more'].map(name=>({dataset:{lightView:name},hidden:false,contains(t){return t===this||t.view===this},querySelector(){return {focus(){}}}}));
const links=views.map(v=>({dataset:{lightNav:v.dataset.lightView},attrs:{href:'#'+v.dataset.lightView},handlers:{},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},getAttribute(k){return this.attrs[k]},addEventListener(k,v){this.handlers[k]=v}}));
const details={tagName:'DETAILS',open:false,parentElement:views[3]},fixture={view:views[3],parentElement:details,closest(){return this.view},scrollIntoView(){}};
const events=[],doc={querySelectorAll(sel){return sel.includes('-view')?views:links},getElementById(id){return id==='fixture-calibration'?fixture:views.find(v=>v.dataset.lightView===id)||null},dispatchEvent(event){events.push(event.detail.view)}},win={location:{hash:''},handlers:{},addEventListener(k,v){this.handlers[k]=v},scrollTo(){}};
const original=globalThis.CustomEvent;
if(!original)globalThis.CustomEvent=class{constructor(type,opts){this.type=type;this.detail=opts.detail}};
try {
 const mounted=mountLightLabNavigation(doc,win);
 assert.equal(mounted.current,'meter');
 assert.equal(views.filter(v=>!v.hidden).length,1);
 assert.equal(links[0].attrs['aria-current'],'page');
 for(const name of ['map','history','more','meter']){
  win.location.hash='#'+name;win.handlers.hashchange();
  assert.equal(mounted.current,name);
  assert.equal(views.filter(v=>!v.hidden).length,1);
  assert.equal(links.filter(l=>l.attrs['aria-current']==='page').length,1);
 }
 win.location.hash='#fixture-calibration';win.handlers.hashchange();
 assert.equal(mounted.current,'more');
 assert.equal(details.open,true);
 assert.equal(viewForHash('#%xx',doc),'meter');
 assert.equal(viewForHash('#unknown',doc),'meter');
 assert.equal(events.join(','),'meter,map,history,more,meter,more');
 console.log('Light Lab navigation: 20 focused assertions passed');
}finally{if(!original)delete globalThis.CustomEvent}
