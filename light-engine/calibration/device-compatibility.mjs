// Offline compatibility review for operator-exported Android metadata and iOS locked evidence.
import {readFileSync} from 'node:fs';
import {buildMeasurementPlan} from '../../site/public-route-patch/assets/thc-light-lab-device-policy-v1.mjs';
import {importRegistryEntry,evaluateRegistryCapture} from './profile-registry.mjs';
import {evaluateNativeCameraCapture} from '../../site/public-route-patch/assets/thc-native-light-import-v1.mjs';

const catalog=JSON.parse(readFileSync(new URL('./fixtures/ios-device-identities.json',import.meta.url),'utf8'));
const iosNames=new Map(catalog.entries.map(x=>[x.hardware,x]));
const label=(x,max=512)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const positive=(x,max=1e12)=>integer(x,1,max);
const bool=x=>typeof x==='boolean';
const optional=(x,fn)=>x===null||fn(x);
const unavailable=reason=>({schema:'thc-light-device-compatibility@1',status:'unavailable',reason,
  ppfd:null,physicalAccuracyVerified:false,runtimeActivationPermitted:false});
const limit=30_000_000,exposureLimit=500_000_000;

export function inspectAndroidInventory(input){
 if(input?.schema!=='thc-light-android-device-inventory@1'||input.metadataOnly!==true||
    input.physicalAccuracyVerified!==false||!['manufacturer','model','deviceCode','product','firmwareFingerprint','osRelease'].every(k=>label(input[k]))||
    !integer(input.sdk,1,1000)||!bool(input.bleHardware)||!Array.isArray(input.cameras)||input.cameras.length>64)
  return unavailable('invalid-device-inventory');
 const ambient=input.ambientSensor;
 if(ambient!==null&&(!ambient||!label(ambient.name)||!label(ambient.vendor)||!integer(ambient.version,0,1e9)||
    !optional(ambient.maximumLux,x=>Number.isFinite(x)&&x>=0)||
    !optional(ambient.resolutionLux,x=>Number.isFinite(x)&&x>=0)||
    !integer(ambient.reportingMode,0,100)||!integer(ambient.minimumDelayUs,-1,1e9)))return unavailable('invalid-ambient-metadata');
 const cameras=[],ids=new Set();
 for(const c of input.cameras){
  if(!c||!label(c.cameraId,128)||ids.has(c.cameraId)||!bool(c.raw)||!bool(c.manualSensor)||
     !optional(c.minIso,positive)||!optional(c.maxIso,positive)||
     !optional(c.minExposureNs,positive)||!optional(c.maxExposureNs,positive)||
     !optional(c.fullArrayWidth,x=>positive(x,100000))||!optional(c.fullArrayHeight,x=>positive(x,100000))||
     !optional(c.cfa,x=>integer(x,0,100))||!optional(c.whiteLevel,positive)||
     !optional(c.timestampSource,x=>integer(x,0,100))||
     !Array.isArray(c.rawSizes)||c.rawSizes.length>256||c.rawSizes.some(s=>!Array.isArray(s)||s.length!==2||s.some(v=>!integer(v,2,100000))))
   return unavailable('invalid-camera-metadata');
  ids.add(c.cameraId);
  const smallest=Math.min(...c.rawSizes.map(([w,h])=>w*h));
  const fullPixels=(c.fullArrayWidth??0)*(c.fullArrayHeight??0);
  const fullAdvertised=c.rawSizes.some(([w,h])=>w===c.fullArrayWidth&&h===c.fullArrayHeight);
  const ranges=positive(c.minIso)&&positive(c.maxIso)&&c.maxIso>=c.minIso&&positive(c.minExposureNs)&&
     positive(c.maxExposureNs)&&c.maxExposureNs>=c.minExposureNs&&c.minExposureNs<=exposureLimit;
  const diagnostic=c.raw&&c.manualSensor&&ranges&&smallest>=4&&smallest<=limit;
  const live=diagnostic&&fullAdvertised&&fullPixels>=4&&fullPixels<=limit&&integer(c.cfa,0,3);
  const stationary=live&&c.timestampSource===1; // Android SENSOR_INFO_TIMESTAMP_SOURCE_REALTIME.
  if(c.diagnosticCandidate!==diagnostic||c.liveRawCandidate!==live||c.stationaryDoseCandidate!==stationary||
     c.fullArrayAdvertised!==fullAdvertised)return unavailable('native-capability-policy-disagreement');
  cameras.push({...c,diagnosticCandidate:diagnostic,liveRawCandidate:live,stationaryDoseCandidate:stationary});
 }
 return {schema:'thc-light-device-compatibility@1',status:'metadata-reviewed-not-calibrated',platform:'android',
  identity:{manufacturer:input.manufacturer,model:input.model,deviceCode:input.deviceCode,firmwareFingerprint:input.firmwareFingerprint},
  cameras,ambientSensor:ambient,externalBleCandidate:input.bleHardware&&input.sdk>=31,
  measurementPlan:buildMeasurementPlan('android',{'relative-raw':cameras.some(c=>c.liveRawCandidate),
   'hardware-lux':ambient!==null,'raw-diagnostic':cameras.some(c=>c.diagnosticCandidate),
   'external-ble':input.bleHardware&&input.sdk>=31}),
  recommendedMode:cameras.some(c=>c.liveRawCandidate)?'relative-raw':ambient!==null?'hardware-lux':
   cameras.some(c=>c.diagnosticCandidate)?'raw-diagnostic':input.bleHardware&&input.sdk>=31?'external-ble':'unavailable',
  ppfd:null,physicalAccuracyVerified:false,runtimeActivationPermitted:false};
}

export function reviewAndroidDeviceMeasurement(inventory,corpus,claimed,setup,capture){
 const reviewed=inspectAndroidInventory(inventory);
 if(reviewed.status==='unavailable')return reviewed;
 const profile=importRegistryEntry(corpus,claimed);
 if(!profile?.screeningPassed||profile.context.basis!=='ppfd')return {...reviewed,reason:'matching-ppfd-profile-required'};
 const p=profile.context,c=reviewed.cameras.find(x=>x.cameraId===p.cameraId);
 if(!c?.liveRawCandidate||p.manufacturer!==inventory.manufacturer||p.deviceModel!==inventory.model||
    p.firmwareFingerprint!==inventory.firmwareFingerprint||p.width!==c.fullArrayWidth||p.height!==c.fullArrayHeight||
    p.cfa!==c.cfa||p.requestedIso<c.minIso||p.requestedIso>c.maxIso||
    p.requestedExposureNs<c.minExposureNs||p.requestedExposureNs>Math.min(c.maxExposureNs,exposureLimit))
  return {...reviewed,reason:'profile-hardware-mismatch'};
 const result=evaluateRegistryCapture(corpus,profile,setup,capture);
 if(!Number.isFinite(result.value)||result.value<0||result.value>3000)
  return {...reviewed,reason:result.reason||'capture-not-admitted'};
 return {...reviewed,status:'experimental-reference-estimate',recommendedMode:'same-context-reference-estimate',
  ppfd:result.value,profileId:profile.profileId};
}

export function reviewIosDeviceMeasurement(capture,corpus=null){
 if(!capture||capture.schema!=='thc-light-ios-locked-bgra-series@1'||
    !label(capture.hardware)||!label(capture.os)||!['front','back'].includes(capture.camera))
  return unavailable('locked-ios-capture-required');
 const device=iosNames.get(capture.hardware);
 const metadata={schema:'thc-light-device-compatibility@1',status:'metadata-reviewed-not-calibrated',
  platform:'ios',identity:{hardware:capture.hardware,model:device?.name??null,
   technicalSpecifications:device?.technicalSpecifications??null,os:capture.os,camera:capture.camera},
  measurementPlan:buildMeasurementPlan('ios',{'relative-bgra':true}),
  recommendedMode:'relative-bgra',ppfd:null,physicalAccuracyVerified:false,runtimeActivationPermitted:false};
 if(corpus?.schema!=='thc-light-ios-calibration-corpus@2')return {...metadata,reason:'matching-locked-profile-required'};
 const result=evaluateNativeCameraCapture(corpus,capture);
 return result?{...metadata,status:'experimental-reference-estimate',recommendedMode:'same-context-reference-estimate',ppfd:result.value}:
  {...metadata,reason:'locked-profile-replay-rejected'};
}
