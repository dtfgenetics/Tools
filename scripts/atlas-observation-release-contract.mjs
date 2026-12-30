// Offline release preflight. No publisher, private keys, or default trusted reviewers.
import {createPublicKey,verify,createHash} from 'node:crypto';
import {evaluateObservationReview} from './atlas-observation-review-contract.mjs';
function canonical(v){
 if(v===null||typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)))return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype)return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 throw new TypeError('Non-JSON release content');
}
const digest=v=>createHash('sha256').update(canonical(v),'utf8').digest('hex');
export const reviewSigningPayload=review=>Buffer.from(canonical({domain:'atlas-scientific-review-v1',review}),'utf8');
export function preflightObservationRelease(dataset,anatomy,signedReviews,trustRegistry){
 const errors=[],entries=[],seen=new Set();
 if(!Array.isArray(signedReviews)||!signedReviews.length)return {eligible:false,publicationEnabled:false,entries:[],errors:['No signed reviews']};
 if(!(trustRegistry instanceof Map))return {eligible:false,publicationEnabled:false,entries:[],errors:['No configured reviewer trust registry']};
 for(const envelope of signedReviews){
  const review=envelope?.review, observationId=review?.observationId;
  if(!observationId||seen.has(observationId)){errors.push('Missing or duplicate observation identity');continue;}
  seen.add(observationId);
  const result=evaluateObservationReview(dataset,anatomy,observationId,review);
  if(!result.structurallyEligible){errors.push(observationId+': '+result.errors.join('; '));continue;}
  const trusted=trustRegistry.get(review.reviewerId);
  if(!trusted||trusted.active!==true||trusted.scope!=='atlas-anatomical-observations'){errors.push(observationId+': reviewer not authorized');continue;}
  try{
   if(typeof envelope.signature!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature))throw Error('Invalid signature encoding');
   const signature=Buffer.from(envelope.signature,'base64');
   if(signature.length!==64||signature.toString('base64')!==envelope.signature)throw Error('Invalid signature encoding');
   const key=createPublicKey(trusted.publicKey);
   if(key.asymmetricKeyType!=='ed25519'||!verify(null,reviewSigningPayload(review),key,signature))throw Error('Signature verification failed');
   entries.push({observationId,recordDigest:result.digest,reviewerId:review.reviewerId,reviewDigest:digest(review),signature:envelope.signature});
  }catch(e){errors.push(observationId+': '+e.message);}
 }
 if(errors.length)return {eligible:false,publicationEnabled:false,entries:[],errors};
 entries.sort((a,b)=>a.observationId<b.observationId?-1:a.observationId>b.observationId?1:0);
 return {eligible:true,publicationEnabled:false,entries,manifestDigest:digest({schemaVersion:1,domain:'atlas-release-preflight-v1',entries}),errors:[]};
}

// Builds a candidate in memory only; release coordinator must separately authorize deployment.
// Recompute preflight from inputs instead of trusting a caller-provided eligibility flag.
export function buildObservationReleaseCandidate(dataset,anatomy,signedReviews,trustRegistry){
 const result=preflightObservationRelease(dataset,anatomy,signedReviews,trustRegistry);
 if(!result.eligible)return {candidate:null,publicationEnabled:false,errors:result.errors};
 const observations=[],sources=new Map();
 for(const entry of result.entries){
  const row=dataset.observations.find(x=>x.id===entry.observationId);
  const source=dataset.sources.find(x=>x.id===row.sourceId);
  observations.push(structuredClone(row));
  sources.set(source.id,structuredClone(source));
 }
 const payload={schemaVersion:1,kind:'atlas-anatomical-observation-release-candidate',taxon:dataset.taxon,scope:dataset.scope,observations,sources:[...sources.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};
 const manifest={schemaVersion:1,kind:'atlas-release-candidate-manifest',payloadDigest:digest(payload),preflightDigest:result.manifestDigest,entries:structuredClone(result.entries)};
 return {candidate:{payload,manifest,manifestDigest:digest(manifest)},publicationEnabled:false,errors:[]};
}
export function verifyObservationReleaseCandidate(candidate,dataset,anatomy,signedReviews,trustRegistry){
 try{
  const expected=buildObservationReleaseCandidate(dataset,anatomy,signedReviews,trustRegistry);
  return !!expected.candidate&&canonical(candidate)===canonical(expected.candidate);
 }catch{return false;}
}
