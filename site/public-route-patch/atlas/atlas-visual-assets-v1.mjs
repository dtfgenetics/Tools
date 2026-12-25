export const VISUAL_BASE_PATH='./assets/';
const validFile=v=>typeof v==='string'&&/^ATLAS-REF-[A-Z0-9-]+-V[0-9]+\.(?:png|webp|jpg)$/.test(v);
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const checks=['subjectAccuracy','cropReview','mobile','tablet','desktop'];
const approved=s=>s&&s.enabled===true&&s.approvalStatus==='approved'&&validFile(s.fileName)&&/^ATLAS-REF-00[1-4]$/.test(s.slotId)&&nonempty(s.title)&&nonempty(s.alt)&&nonempty(s.attribution)&&nonempty(s.license)&&nonempty(s.source)&&checks.every(k=>s.approval?.[k]===true)&&['supported_representation','illustrative_approximation','measured'].includes(s.evidenceTier)&&Array.isArray(s.structureIds)&&s.structureIds.length>0&&Array.from(s.structureIds).every(nonempty);
export function getApprovedVisuals(manifest,structureId=null){
 if(manifest?.schemaVersion!=='1.0.0'||!Array.isArray(manifest.slots))return [];
 const ids=new Set(),files=new Set();
 for(const s of manifest.slots){
 if(!s||!nonempty(s.slotId)||ids.has(s.slotId)||!validFile(s.fileName)||files.has(s.fileName))return [];
 ids.add(s.slotId);files.add(s.fileName);
 }
 return manifest.slots.filter(s=>approved(s)&&(structureId===null||s.structureIds.includes(structureId)));
}
export function renderVisualSlotCard(slot){
 const figure=document.createElement('figure');
 figure.className='atlas-visual-slot';
 const caption=document.createElement('figcaption');
 if(!approved(slot)){
 figure.classList.add('atlas-visual-slot--pending');
 caption.textContent='Approved visual pending';
 figure.append(caption);
 return figure;
 }
 figure.dataset.slotId=slot.slotId;
 const img=document.createElement('img');
 img.alt=slot.alt;img.loading='lazy';img.decoding='async';
 caption.textContent=slot.title+' ('+slot.evidenceTier.replace(/_/g,' ')+')';
 img.addEventListener('error',()=>{img.remove();caption.textContent='Approved visual unavailable';},{once:true});
 img.src=new URL(VISUAL_BASE_PATH+slot.fileName,import.meta.url).href;
 figure.append(img,caption);
 return figure;
}

export async function mountApprovedVisuals(container,{fetcher=globalThis.fetch}={}){
 if(!container)return false;
 container.replaceChildren();
 container.hidden=true;
 try{
 const response=await fetcher(new URL('./assets/atlas-visual-manifest-v1.json',import.meta.url));
 if(!response.ok)return false;
 const slots=getApprovedVisuals(await response.json()).filter(s=>s.structureMappingStatus==='verified');
 if(!slots.length)return true;
 for(const slot of slots)container.append(renderVisualSlotCard(slot));
 container.hidden=false;
 return true;
 }catch{
 container.replaceChildren();
 container.hidden=true;
 return false;
 }
}
