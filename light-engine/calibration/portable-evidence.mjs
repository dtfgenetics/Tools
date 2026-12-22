// RFC 8785 serialization for bounded, already parsed JSON evidence.
import {createHash} from 'node:crypto';

const MAX_DEPTH=64,MAX_NODES=250000,MAX_TEXT=16*1024*1024;
function string(value){
 // Reject unpaired UTF-16 surrogates instead of allowing escaped invalid Unicode.
 for(let i=0;i<value.length;i++){
  const c=value.charCodeAt(i);
  if(c>=0xd800&&c<=0xdbff){
   const next=value.charCodeAt(++i);
   if(!(next>=0xdc00&&next<=0xdfff))throw new TypeError('Invalid Unicode');
  }else if(c>=0xdc00&&c<=0xdfff)throw new TypeError('Invalid Unicode');
 }
 return JSON.stringify(value);
}

export function canonicalEvidence(value){
 const ancestors=new Set();let nodes=0,total=0;
 const emit=s=>{total+=s.length;if(total>MAX_TEXT)throw new RangeError('Evidence too large');return s};
 function encode(v,depth){
  if(++nodes>MAX_NODES||depth>MAX_DEPTH)throw new RangeError('Evidence complexity limit');
  if(v===null)return emit('null');
  if(typeof v==='string')return emit(string(v));
  if(typeof v==='boolean')return emit(v?'true':'false');
  if(typeof v==='number'){
   if(!Number.isFinite(v))throw new TypeError('Nonfinite number');
   return emit(JSON.stringify(v));
  }
  if(typeof v!=='object'||ancestors.has(v))throw new TypeError('Non-JSON value or cycle');
  const array=Array.isArray(v),prototype=Object.getPrototypeOf(v);
  if(array?prototype!==Array.prototype:prototype!==Object.prototype&&prototype!==null)throw new TypeError('Non-JSON prototype');
  const keys=Reflect.ownKeys(v);
  if(keys.some(k=>typeof k!=='string'))throw new TypeError('Non-JSON key');
  ancestors.add(v);
  const property=k=>{
   const d=Object.getOwnPropertyDescriptor(v,k);
   if(!d||!d.enumerable||!Object.hasOwn(d,'value'))throw new TypeError('Non-JSON property');
   return encode(d.value,depth+1);
  };
  let out;
  if(array){
   if(v.length>MAX_NODES||keys.length!==v.length+1)throw new TypeError('Sparse or extended array');
   const parts=[];
   for(let i=0;i<v.length;i++)parts.push(property(String(i)));
   emit('[]'+','.repeat(Math.max(0,parts.length-1)));
   out='['+parts.join(',')+']';
  }else{
   const parts=keys.sort().map(k=>emit(string(k))+emit(':')+property(k));
   emit('{}'+','.repeat(Math.max(0,parts.length-1)));
   out='{'+parts.join(',')+'}';
  }
  ancestors.delete(v);
  return out;
 }
 return encode(value,0);
}
export const portableEvidenceSha256=value=>createHash('sha256').update(canonicalEvidence(value),'utf8').digest('hex');
