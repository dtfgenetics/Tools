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
