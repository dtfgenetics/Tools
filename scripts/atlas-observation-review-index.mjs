// Offline review inventory only. This module is not a public publisher.
const text = v => typeof v === 'string' && v.trim().length > 0;
const num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const id = v => text(v) && v === v.trim();
const own = (o,k) => Object.hasOwn(o,k);
function unique(items,label) {
  if (!Array.isArray(items)) throw new TypeError(label+' must be an array');
  const map = new Map();
  for (const item of items) {
    if (!item || !id(item.id) || map.has(item.id)) throw new Error('Invalid or duplicate '+label+' ID');
    map.set(item.id,item);
  }
  return map;
}
export function buildObservationReviewIndex(dataset, anatomy) {
  if (dataset?.schemaVersion !== 1 || dataset.status !== 'source-checked-pending-independent-review' || !text(dataset.scope)) throw new Error('Unsupported review dataset');
  const sources=unique(dataset.sources,'source');
  const structures=unique(anatomy?.structures,'structure');
  const observations=unique(dataset.observations,'observation');
  for (const s of sources.values()) {
    if (!text(s.doi) || !/^10\.\d{4,9}\/\S+$/.test(s.doi) || s.url !== 'https://doi.org/'+s.doi || !text(s.authors) || !text(s.title) || s.license !== 'CC-BY-4.0') throw new Error('Invalid source: '+s.id);
  }
  const byStructure=new Map();
  for (const row of observations.values()) {
    if (!sources.has(row.sourceId) || !structures.has(row.structureId)) throw new Error('Unknown source or structure: '+row.id);
    if (!['trait','tissue','stage','method','locator','limitation'].every(k=>text(row[k])) || !Array.isArray(row.genotypes) || !row.genotypes.length || !row.genotypes.every(text)) throw new Error('Missing observation context: '+row.id);
    if (!(row.sampleSize===null || (Number.isInteger(row.sampleSize)&&row.sampleSize>0))) throw new Error('Invalid sample size: '+row.id);
    // Explicitly reject embedded approvals. Only a future trusted release can authorize publication.
    if (['review','reviewStatus','approval','approved','publicationStatus','publicationEligible','reviewDecision'].some(k=>own(row,k))) throw new Error('Embedded review metadata not supported: '+row.id);
    let display;
    if (row.statistic==='reported-range' && row.unit==='um' && num(row.min) && num(row.max) && row.max>=row.min && !own(row,'value') && !own(row,'sd')) {
      display=row.min+'–'+row.max+' µm (reported range)';
    } else if (row.statistic==='reported-count' && row.unit==='1' && Number.isSafeInteger(row.value) && row.value>=0 && !own(row,'min') && !own(row,'max') && !own(row,'sd')) {
      display=row.value+' (reported count)';
    } else if (row.statistic==='reported-mean-sd' && ['mm','um','1'].includes(row.unit) && num(row.value) && num(row.sd) && Number.isInteger(row.sampleSize) && row.sampleSize>1 && text(row.sampleUnit) && !own(row,'min') && !own(row,'max')) {
      display=row.value+' ± '+row.sd+(row.unit==='1'?'':row.unit==='um'?' µm':' mm')+' (mean ± SD)';
    } else throw new Error('Invalid measurement: '+row.id);
    const entry={observation:structuredClone(row),source:structuredClone(sources.get(row.sourceId)),display,reviewStatus:'pending-independent-review',publicationEligible:false};
    if (!byStructure.has(row.structureId)) byStructure.set(row.structureId,[]);
    byStructure.get(row.structureId).push(entry);
  }
  return Object.freeze({
    total:observations.size,
    forReview(structureId) {
      if (!structures.has(structureId)) return {status:'unknown-structure',records:[]};
      const rows=byStructure.get(structureId)||[];
      return {status:rows.length?'pending-review':'no-pilot-records',records:structuredClone(rows)};
    },
    forPublic(structureId) {
      return {status:structures.has(structureId)?'no-authorized-release':'unknown-structure',records:[]};
    }
  });
}
