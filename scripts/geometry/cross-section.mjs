import earcut, {deviation} from './vendor/earcut/earcut.mjs';
// Planar educational section from supplied, simple non-intersecting rings.
// This is not a mesh slicing or botanical reconstruction algorithm.
export function buildSectionMesh(rings,{z=0}={}){
 if(!Array.isArray(rings)||!rings.length||!Number.isFinite(z))throw new TypeError('valid rings and plane required');
 const flat=[],holes=[];
 for(const [i,ring] of rings.entries()){
  if(!Array.isArray(ring)||ring.length<3||ring.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)))throw new TypeError('invalid ring');
  if(i)holes.push(flat.length/2);
  if(ring.some((p,j)=>p[0]===ring[(j+1)%ring.length][0]&&p[1]===ring[(j+1)%ring.length][1]))throw new RangeError('duplicate adjacent vertices');
  flat.push(...ring.flat());
 }
 const indices=earcut(flat,holes,2);
 if(!indices.length||!Number.isFinite(deviation(flat,holes,2,indices))||deviation(flat,holes,2,indices)>1e-8)throw new RangeError('section triangulation failed');
 const vertices=flat.reduce((a,v,i)=>{if(i%2===0)a.push([v,flat[i+1],z]);return a;},[]);
 const faces=[];
 for(let i=0;i<indices.length;i+=3){
  let [a,b,c]=indices.slice(i,i+3);const p=vertices[a],q=vertices[b],r=vertices[c];
  const cross=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  if(!Number.isFinite(cross)||cross===0)throw new RangeError('degenerate triangle');
  if(cross<0)[b,c]=[c,b];faces.push([a,b,c]);
 }
 return {vertices,faces};
}
