// Stable identities for migration of legacy, name-keyed pedigree data.
// This module deliberately stages imports; it cannot certify a relationship.
const key=name=>String(name).trim().normalize('NFC').replace(/[’‘]/g,"'").toLowerCase();
const validName=n=>typeof n==='string'&&n===n.trim()&&n.length>0&&n.length<=160&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(n);
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id)&&!['__proto__','constructor','prototype'].includes(id);
const DEFAULT_ALIASES=Object.freeze([['Blue Glue','Blue Cali Glue F1'],['Blue Cali Glue','Blue Cali Glue F1'],['Blue Glue F1','Blue Cali Glue F1'],['Blueberry Bubblegum F1','Blue Bubblegum F1']]);
const fail=message=>{throw new Error(message);};
function indexOf(registry){
 const byId=new Map(),byName=new Map();
 for(const r of registry.records){
  if(!validId(r.id)||byId.has(r.id)||!validName(r.name)||!Array.isArray(r.aliases)||r.aliases.some(a=>!validName(a)))fail('Invalid or duplicate identity');
  byId.set(r.id,r);
  for(const n of [r.name,...r.aliases]){
   const k=key(n);if(byName.has(k)&&byName.get(k)!==r.id)fail('Ambiguous name or alias: '+n);
   byName.set(k,r.id);
  }
 }
 return {byId,byName};
}
export function validateRegistry(registry){
 if(!registry||registry.schema!==1||!Array.isArray(registry.records)||registry.records.length>10000)fail('Invalid registry schema');
 const {byId}=indexOf(registry);
 for(const r of registry.records){
  if(!Array.isArray(r.parents)||r.parents.length!==2||r.parents.some(p=>p!==null&&!byId.has(p))||typeof r.roles!=='boolean'||typeof r.cultivar!=='boolean'||!['confirmed','supported','reported','unknown'].includes(r.status))fail('Invalid relationship: '+r.name);
  if(r.roles&&r.parents.some(p=>p===null))fail('Established roles require both parents: '+r.name);
 }
 // Kahn traversal avoids stack overflow with long imported pedigrees.
 const remaining=new Map(),children=new Map();
 for(const r of registry.records){
  const parents=[...new Set(r.parents.filter(p=>p!==null))];
  remaining.set(r.id,parents.length);
  for(const p of parents){if(!children.has(p))children.set(p,[]);children.get(p).push(r.id);}
 }
 const ready=[...remaining].filter(([,n])=>n===0).map(([id])=>id);
 for(let i=0;i<ready.length;i++)for(const c of children.get(ready[i])||[]){const n=remaining.get(c)-1;remaining.set(c,n);if(n===0)ready.push(c);}
 if(ready.length!==registry.records.length)fail('Ancestral cycle');
 return registry;
}
export function migrateStudioRecords(legacy,makeId,aliasPairs=DEFAULT_ALIASES){
 if(!legacy||typeof legacy!=='object'||Array.isArray(legacy)||typeof makeId!=='function')fail('Invalid legacy registry or ID factory');
 const entries=Object.entries(legacy);
 if(entries.length>10000)fail('Registry too large');
 const records=entries.map(([name,r])=>{
  if(!validName(name)||!r||!Array.isArray(r.parents)||r.parents.length!==2||r.parents.some(p=>typeof p!=='string')||typeof r.roles!=='boolean'||typeof r.cultivar!=='boolean'||!['confirmed','supported','reported','unknown'].includes(r.status))fail('Invalid legacy record: '+name);
  return {id:makeId(),name,aliases:[],parents:[null,null],roles:r.roles,cultivar:r.cultivar,status:r.status,legacyName:name};
 });
 const registry={schema:1,records};
 const {byName}=indexOf(registry);
 for(let i=0;i<entries.length;i++)records[i].parents=entries[i][1].parents.map(p=>{if(!p)return null;const id=byName.get(key(p));if(!id)fail('Missing parent: '+p);return id;});
 // Only apply explicitly documented aliases, never combine existing records.
 for(const [alias,target] of aliasPairs){
  const targetId=byName.get(key(target));
  if(!targetId)continue;
  const existing=byName.get(key(alias));
  if(existing&&existing!==targetId)fail('Alias conflicts with existing identity: '+alias);
  if(!existing){records.find(r=>r.id===targetId).aliases.push(alias);byName.set(key(alias),targetId);}
 }
 return validateRegistry(registry);
}
export function resolveIdentity(registry,name){
 return indexOf(validateRegistry(registry)).byName.get(key(name))??null;
}
export function renameIdentity(registry,id,newName){
 validateRegistry(registry);
 if(!validName(newName))fail('Invalid display name');
 const next=structuredClone(registry);
 const r=next.records.find(x=>x.id===id);if(!r)fail('Unknown identity');
 if(key(r.name)!==key(newName))r.aliases=[...r.aliases.filter(a=>key(a)!==key(newName)),r.name];
 r.name=newName;
 return validateRegistry(next);
}
// Read existing Builder row order without granting trust or changing the registry.
// Legacy builder A = seed parent, B = pollen parent; Studio L = pollen, R = seed.
// Imported names that cannot be resolved require explicit identity review.
export function stageBuilderRow(registry,row){
 const {byName,byId}=indexOf(validateRegistry(registry));
 if(!row||![row.child,row.a,row.b].every(validName))fail('Invalid builder row');
 const ids=[row.child,row.b,row.a].map(n=>byName.get(key(n))??null);
 const [id,left,right]=ids;
 const r=byId.get(id);
 let disposition='review-required';
 if(ids.some(v=>v===null))disposition='unresolved-identity';
 else if(id===left||id===right)disposition='self-parenting';
 else if(r.roles&&(r.parents[0]!==left||r.parents[1]!==right))disposition='ordered-parent-conflict';
 else if(!r.roles&&r.parents.every(Boolean)&&JSON.stringify([...r.parents].sort())!==JSON.stringify([left,right].sort()))disposition='parent-conflict';
 return {identityId:id,parents:[left,right],roles:true,disposition,sourceRecordId:typeof row.id==='string'?row.id:null,trust:'unreviewed'};
}
