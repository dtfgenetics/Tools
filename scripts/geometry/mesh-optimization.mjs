import {MeshoptEncoder} from './vendor/meshoptimizer/meshopt_encoder.js';
import {MeshoptDecoder} from './vendor/meshoptimizer/meshopt_decoder.mjs';
import {MeshoptSimplifier} from './vendor/meshoptimizer/meshopt_simplifier.js';
const bytes=v=>new Uint8Array(v.buffer,v.byteOffset,v.byteLength);
function validate(positions,indices){
 if(!(positions instanceof Float32Array)||!positions.length||positions.length%3||!positions.every(Number.isFinite))throw new TypeError('finite XYZ positions required');
 if(!(indices instanceof Uint32Array)||!indices.length||indices.length%3||indices.some(i=>i>=positions.length/3))throw new TypeError('valid triangle indices required');
}
async function ready(){
 if(!MeshoptEncoder.supported||!MeshoptDecoder.supported||!MeshoptSimplifier.supported)throw new Error('Meshoptimizer WebAssembly unavailable');
 await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
}
export async function compressGeometry(positions,indices){
 validate(positions,indices);await ready();
 const count=positions.length/3;
 // Sequence encoding preserves exact index order, including triangle orientation.
 const vertex=MeshoptEncoder.encodeVertexBuffer(bytes(positions),count,12);
 const index=MeshoptEncoder.encodeIndexSequence(bytes(indices),indices.length,4);
 const decodedPositions=new Float32Array(positions.length),decodedIndices=new Uint32Array(indices.length);
 MeshoptDecoder.decodeVertexBuffer(bytes(decodedPositions),count,12,vertex);
 MeshoptDecoder.decodeIndexSequence(bytes(decodedIndices),indices.length,4,index);
 if(bytes(decodedPositions).some((v,i)=>v!==bytes(positions)[i])||decodedIndices.some((v,i)=>v!==indices[i]))throw new Error('lossless round-trip failed');
 return {vertex,index,vertexCount:count,indexCount:indices.length,rawBytes:positions.byteLength+indices.byteLength,encodedBytes:vertex.byteLength+index.byteLength};
}
export async function simplifyGeometry(positions,indices,{targetIndexCount,targetError=.01}={}){
 validate(positions,indices);
 if(!Number.isInteger(targetIndexCount)||targetIndexCount<3||targetIndexCount>indices.length||targetIndexCount%3||!Number.isFinite(targetError)||targetError<0||targetError>1)throw new RangeError('invalid simplification target');
 await ready();
 // Lock open boundaries; per-organ input required. This does not preserve arbitrary internal labels or UV seams.
 const [result,error]=MeshoptSimplifier.simplify(indices.slice(),positions,3,targetIndexCount,targetError,['LockBorder']);
 if(!result.length||result.length%3||result.length>indices.length||result.some(i=>i>=positions.length/3)||!Number.isFinite(error)||error<0||error>targetError+1e-6)throw new Error('invalid simplified geometry');
 return {indices:result,error,targetReached:result.length<=targetIndexCount};
}

export function validateBotanicalGeometry(positions,indices,{areaEpsilon=1e-10,maxDegenerateRatio=.02}={}){
 validate(positions,indices);
 if(!Number.isFinite(areaEpsilon)||areaEpsilon<0||!Number.isFinite(maxDegenerateRatio)||maxDegenerateRatio<0||maxDegenerateRatio>1)throw new RangeError('invalid geometry thresholds');
 let degenerate=0;
 const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
 for(let i=0;i<positions.length;i++){
  const axis=i%3;
  bounds.min[axis]=Math.min(bounds.min[axis],positions[i]);
  bounds.max[axis]=Math.max(bounds.max[axis],positions[i]);
 }
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
  const u=[0,1,2].map(j=>positions[b+j]-positions[a+j]);
  const v=[0,1,2].map(j=>positions[c+j]-positions[a+j]);
  const area=.5*Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]);
  if(area<=areaEpsilon)degenerate++;
 }
 const triangleCount=indices.length/3,degenerateRatio=degenerate/triangleCount;
 return {ok:degenerateRatio<=maxDegenerateRatio&&degenerate<triangleCount,triangleCount,degenerate,degenerateRatio,bounds};
}
