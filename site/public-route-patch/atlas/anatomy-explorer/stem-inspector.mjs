import {stemRegions,pickStemRegion} from './stem-regions.mjs';
import {mountSectionViewer} from './section-viewer.mjs';
const diagram=document.getElementById('stem-tissue-diagram'),controls=document.getElementById('stem-tissue-controls'),status=document.getElementById('stem-tissue-status');
if(diagram&&controls&&status){
 const svgNS='http://www.w3.org/2000/svg',paths=[];
 function choose(r){for(const [id,path] of paths)path.setAttribute('fill',id===r.id?'#edc977':stemRegions.find(p=>p.id===id).color);for(const b of controls.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.tissue===r.id));status.textContent=r.label+' — '+r.description;document.dispatchEvent(new CustomEvent('atlas:stem-selection',{detail:r.id}));}
 for(const r of stemRegions){for(const region of r.regions){const path=document.createElementNS(svgNS,'path');path.setAttribute('d',region.svgPath);path.setAttribute('fill-rule','evenodd');path.setAttribute('transform','scale(300)');diagram.append(path);paths.push([r.id,path]);}const b=document.createElement('button');b.type='button';b.dataset.tissue=r.id;b.textContent=r.label;b.addEventListener('click',()=>choose(r));controls.append(b);}
 diagram.addEventListener('click',e=>{const ctm=diagram.getScreenCTM();if(!ctm)return;const p=diagram.createSVGPoint();p.x=e.clientX;p.y=e.clientY;try{const local=p.matrixTransform(ctm.inverse()),hit=pickStemRegion(local.x/300,local.y/300);if(hit)choose(hit);}catch{}});
 document.addEventListener('atlas:stem-select',e=>{const r=stemRegions.find(r=>r.id===e.detail);if(r)choose(r);});
 mountSectionViewer({prefix:'stem',regions:stemRegions,loadGeometry:()=>import('./stem-section-geometry.mjs'),colors:Object.fromEntries(stemRegions.map(r=>[r.id,r.color])),aspect:1,label:'Rotatable conceptual stem section. Use tissue buttons for keyboard selection.'});
 controls.hidden=false;choose(stemRegions[0]);
}
