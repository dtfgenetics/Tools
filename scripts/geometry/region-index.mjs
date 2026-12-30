import {getLongestEdgeIndex} from './vendor/three-mesh-bvh/ArrayBoxUtilities.mjs';
import {getBounds} from './vendor/three-mesh-bvh/computeBoundsUtils.mjs';
import {partition} from './vendor/three-mesh-bvh/sortUtils.mjs';
const valid=(p)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
export function buildRegionIndex(regions,{leafSize=4}={}){
 if(!Array.isArray(regions)||!Number.isInteger(leafSize)||leafSize<1)throw new TypeError('invalid regions or leaf size');
 const ids=new Set(), bounds=new Float64Array(regions.length*6),order=Uint32Array.from(regions,(_,i)=>i);
 const records=regions.map((r,i)=>{
  if(typeof r.id!=='string'||!r.id||ids.has(r.id)||!valid(r.min)||!valid(r.max)||r.min.some((x,j)=>x>r.max[j]))throw new TypeError('invalid region');
  ids.add(r.id);
  for(let j=0;j<3;j++){const c=r.min[j]/2+r.max[j]/2,h=r.max[j]/2-r.min[j]/2;if(!Number.isFinite(c+h)||!Number.isFinite(c-h))throw new RangeError('region bounds overflow');bounds[i*6+j*2]=c;bounds[i*6+j*2+1]=h;}
  return {id:r.id,min:r.min.slice(),max:r.max.slice()};
 });
 function build(offset,count,depth){
  const box=new Float64Array(6), centers=new Float64Array(6);
  getBounds(bounds,offset,count,box,centers);
  // Round-off in center/half reconstruction must not exclude boundary points.
  for(let i=offset;i<offset+count;i++){const r=records[order[i]];for(let j=0;j<3;j++){box[j]=Math.min(box[j],r.min[j]);box[j+3]=Math.max(box[j+3],r.max[j]);}}
  const leaf=()=>({box,indices:Array.from(order.subarray(offset,offset+count))});
  if(count<=leafSize||depth>=32)return leaf();
  const axis=getLongestEdgeIndex(centers);
  if(axis<0||centers[axis]===centers[axis+3])return leaf();
  const pos=centers[axis]/2+centers[axis+3]/2;
  const split=partition(order,1,bounds,offset,count,{axis,pos});
  if(split===offset||split===offset+count)return leaf();
  return {box,left:build(offset,split-offset,depth+1),right:build(split,offset+count-split,depth+1)};
 }
 const root=records.length?build(0,records.length,0):null;
 const within=(p,min,max)=>p.every((x,j)=>x>=min[j]&&x<=max[j]);
 return Object.freeze({size:records.length,queryPoint(point){
  if(!valid(point))throw new TypeError('invalid point');const hits=[];
  function visit(node){if(!node||!within(point,node.box.subarray(0,3),node.box.subarray(3)))return;
   if(node.indices){for(const i of node.indices){const r=records[i];if(within(point,r.min,r.max))hits.push(i);}}else{visit(node.left);visit(node.right);}}
  visit(root);return hits.sort((a,b)=>a-b).map(i=>records[i].id);
 }});
}
