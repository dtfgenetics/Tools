// Convert the native one-shot evidence into a laboratory flat-field capture.
// The operator supplies physical setup and reference instrument metadata; the phone
// cannot verify those assertions. No correction is applied here.
const label=x=>typeof x==='string'&&x.trim().length>0&&x.length<=512;
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const device=['manufacturer','deviceModel','firmwareFingerprint','cameraId'];
const setup=['physicalUnitId','diffuserId','spectrumId','geometryId','referenceInstrument','referenceCalibrationId'];
const shape=['width','height','rowStride','cfa','whiteLevel','actualIso','actualExposureNs','tiles'];
export function nativeSpatialCapture(native,lab){
 if(!native||native.schema!=='thc-light-native-spatial-raw@1'||native.status!=='uncalibrated-spatial-diagnostic'||native.fullArrayParityAligned!==true||!lab||lab.sameSetupConfirmed!==true||
    !setup.every(k=>label(lab[k]))||!label(lab.captureId)||!label(lab.session)||!['fit','holdout'].includes(lab.phase)||!Number.isFinite(lab.referenceIrradianceWm2)||lab.referenceIrradianceWm2<=0)return null;
 const c=native.context;
 if(!c||!device.every(k=>label(c[k]))||![3,5].includes(c.tiles)||!integer(c.width,c.tiles*2,10000)||!integer(c.height,c.tiles*2,10000)||c.width%2||c.height%2||c.width*c.height>30_000_000||
    !integer(c.rowStride,c.width*2,c.width*2+4096)||c.rowStride%2||!integer(c.cfa,0,3)||!integer(c.whiteLevel,1,65535)||!integer(c.actualIso,1,100000)||!integer(c.actualExposureNs,1,500_000_000)||
    native.requestedIso!==c.actualIso||!integer(native.requestedExposureNs,1,500_000_000)||Math.abs(native.requestedExposureNs-c.actualExposureNs)>.02*native.requestedExposureNs||
    !integer(native.capturedAtEpochMs,1,8640000000000000)||typeof native.timestampNs!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(native.timestampNs)||BigInt(native.timestampNs)>9223372036854775807n||
    typeof native.rawSha256!=='string'||!/^[0-9a-f]{64}$/.test(native.rawSha256))return null;
 const n=c.tiles,cols=c.width/2,rows=c.height/2;
 if(!Array.isArray(native.black)||native.black.length!==4||native.black.some(v=>!Number.isFinite(v)||v<0||v>=c.whiteLevel)||
    !Array.isArray(native.counts)||native.counts.length!==n*n||!Array.isArray(native.means)||native.means.length!==n*n)return null;
 for(let i=0;i<n*n;i++){
  const x=i%n,y=Math.floor(i/n),expected=(Math.ceil((x+1)*cols/n)-Math.ceil(x*cols/n))*(Math.ceil((y+1)*rows/n)-Math.ceil(y*rows/n));
  if(native.counts[i]!==expected||!Array.isArray(native.means[i])||native.means[i].length!==4||native.means[i].some((v,j)=>!Number.isFinite(v)||v<.01*(c.whiteLevel-native.black[j])||v>.8*(c.whiteLevel-native.black[j])))return null;
 }
 const context=Object.fromEntries([...setup.map(k=>[k,lab[k]]),...device.map(k=>[k,c[k]]),...shape.map(k=>[k,c[k]])]);
 return {captureId:lab.captureId,session:lab.session,phase:lab.phase,sameSetupConfirmed:true,referenceIrradianceWm2:lab.referenceIrradianceWm2,timestampNs:native.timestampNs,
  frame:{schema:'thc-light-flat-tiles@1',context,black:[...native.black],counts:[...native.counts],means:native.means.map(row=>[...row]),rawSha256:native.rawSha256},
  capturedAtEpochMs:native.capturedAtEpochMs,source:'native-spatial-statistics-not-authenticated'};
}
