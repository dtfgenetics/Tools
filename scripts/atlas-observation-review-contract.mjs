// Offline structural review validation. Does not authenticate reviewers or publish data.
import {createHash} from 'node:crypto';
import {buildObservationReviewIndex} from './atlas-observation-review-index.mjs';
function canonical(value){
  if(value===null || typeof value==='string' || typeof value==='boolean' || (typeof value==='number'&&Number.isFinite(value)))return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype)return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  throw new TypeError('Non-JSON review content');
}
const sha=value=>createHash('sha256').update(canonical(value),'utf8').digest('hex');
const id=value=>typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(value);
const note=value=>typeof value==='string'&&value.trim().length>0&&value.length<=4000;
function utc(value){
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)||!Number.isFinite(Date.parse(value)))return false;
  return new Date(value).toISOString().replace('.000Z','Z')===value;
}
export function observationReviewDigest(dataset,anatomy,observationId){
  buildObservationReviewIndex(dataset,anatomy);
  const row=dataset.observations.find(r=>r.id===observationId);
  if(!row)throw new Error('Unknown observation');
  const source=dataset.sources.find(s=>s.id===row.sourceId);
  const structure=anatomy.structures.find(s=>s.id===row.structureId);
  return sha({contract:'atlas-observation-review-v1',schemaVersion:dataset.schemaVersion,taxon:dataset.taxon,scope:dataset.scope,row,source,structure});
}
export function evaluateObservationReview(dataset,anatomy,observationId,review){
  const errors=[];let digest=null;
  try{digest=observationReviewDigest(dataset,anatomy,observationId);}catch(e){errors.push(e.message);}
  const fields=['schemaVersion','observationId','recordDigest','reviewerId','reviewedAt','decision','notes'];
  if(!review||typeof review!=='object'||Array.isArray(review)||Object.keys(review).length!==fields.length||!fields.every(k=>Object.hasOwn(review,k)))errors.push('Invalid review fields');
  if(review?.schemaVersion!==1||review?.observationId!==observationId||!id(review?.reviewerId)||!utc(review?.reviewedAt)||!note(review?.notes)||!['approved','rejected'].includes(review?.decision))errors.push('Invalid review metadata');
  if(!digest||review?.recordDigest!==digest)errors.push('Review digest mismatch');
  if(review?.decision!=='approved')errors.push('Not approved');
  return {structurallyEligible:errors.length===0,publicationEligible:false,reviewerAuthenticated:false,digest,errors};
}
