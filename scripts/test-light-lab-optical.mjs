import assert from 'node:assert/strict';
import {readExposureMetadata,analyzeOpticalFrame,analyzeFrameChromaticity,classifyLightSource,spectrumFactorForSource,planCameraHandshake,confirmCameraHandshake,summarizeOpticalWindow,estimateUncalibratedCameraPpfd,exposureTimeToSeconds} from '../site/public-route-patch/assets/thc-light-lab-optical-v1.mjs';
function fixture(le=true){
 const bytes=new ArrayBuffer(84),v=new DataView(bytes);
 v.setUint16(0,0xffd8);v.setUint16(2,0xffe1);v.setUint16(4,80);v.setUint32(6,0x45786966);v.setUint16(10,0);
 const t=12,u16=(o,x)=>v.setUint16(t+o,x,le),u32=(o,x)=>v.setUint32(t+o,x,le);
 u16(0,le?0x4949:0x4d4d);u16(2,42);u32(4,8);u16(8,1);
 u16(10,0x8769);u16(12,4);u32(14,1);u32(18,26);u32(22,0);
 u16(26,3);
 const tag=(o,id,type,val)=>{u16(o,id);u16(o+2,type);u32(o+4,1);if(type===3)u16(o+8,val);else u32(o+8,val)};
 tag(28,0x829a,5,70);tag(40,0x829d,5,78);tag(52,0x8827,3,100);u32(64,0);
 // expand to include both rationals and JPEG EOI
 const out=new ArrayBuffer(100);new Uint8Array(out).set(new Uint8Array(bytes));const w=new DataView(out);w.setUint16(4,94);
 w.setUint32(t+70,1,le);w.setUint32(t+74,100,le);w.setUint32(t+78,28,le);w.setUint32(t+82,10,le);w.setUint16(98,0xffd9);
 return out;
}
function run(assert){
 for(const endian of [true,false]){const m=readExposureMetadata(fixture(endian));assert(m?.iso===100&&m.exposureSeconds===.01&&m.fNumber===2.8)}
 assert(readExposureMetadata(new ArrayBuffer(0))===null);
 assert(readExposureMetadata(fixture().slice(0,50))===null);
 const zero=fixture();new DataView(zero).setUint32(86,0,true);assert(readExposureMetadata(zero)===null);
 const bad=fixture();new DataView(bad).setUint32(30,0xffffffff,true);assert(readExposureMetadata(bad)===null);
 const pixels=new Uint8ClampedArray([100,100,100,255,100,100,100,255]);
 const good=analyzeOpticalFrame(pixels,2,1);assert(Math.abs(good.mean-100)<1e-9&&good.channelNearLimitFraction===0);
 const red=analyzeOpticalFrame(new Uint8ClampedArray([255,0,0,255]),1,1);assert(red.channelNearLimitFraction===1&&red.nearWhiteFraction===0);
 assert(analyzeOpticalFrame(new Uint8ClampedArray([0,0,0,0]),1,1)===null);
 assert(analyzeOpticalFrame(pixels,1,1)===null);
 const frames=Array.from({length:5},(_,i)=>({...good,timeMs:i*300}));
 assert(summarizeOpticalWindow(frames).passesProvisionalQuality);
 assert(!summarizeOpticalWindow(frames.map((f,i)=>i===2?{...f,mean:150}:f)).passesProvisionalQuality);
 assert(!summarizeOpticalWindow(frames.map((f,i)=>i===2?{...f,channelNearLimitFraction:.2}:f)).passesProvisionalQuality);
 assert(summarizeOpticalWindow(frames.slice(0,4))===null);
 assert(summarizeOpticalWindow(frames.map(f=>({...f,timeMs:0})))===null);
 assert(summarizeOpticalWindow(frames.map((f,i)=>({...f,timeMs:i*100})))===null);
 assert(exposureTimeToSeconds(100)===0.01);
 const exposed=estimateUncalibratedCameraPpfd({mean:118,exposureTime:100,iso:100,aperture:2,nearWhiteFraction:0});
 assert(exposed?.method==='exposure'&&exposed.ppfd>0&&exposed.ppfd<=3000&&exposed.status==='uncalibrated-camera-estimate');
 const brighter=estimateUncalibratedCameraPpfd({mean:118,exposureTime:50,iso:100,aperture:2,nearWhiteFraction:0});
 assert(brighter.ppfd>exposed.ppfd);
 const fallback=estimateUncalibratedCameraPpfd({mean:160,nearWhiteFraction:0});
 assert(fallback?.method==='brightness'&&fallback.ppfd>0);
 assert(estimateUncalibratedCameraPpfd({mean:300})===null);
 const sunEstimate=estimateUncalibratedCameraPpfd({mean:118,exposureTime:100,iso:100,aperture:2,nearWhiteFraction:0,spectrumFactor:spectrumFactorForSource('sun')});
 const hpsEstimate=estimateUncalibratedCameraPpfd({mean:118,exposureTime:100,iso:100,aperture:2,nearWhiteFraction:0,spectrumFactor:spectrumFactorForSource('hps')});
 assert(sunEstimate.ppfd>hpsEstimate.ppfd);
 const blurpleEstimate=estimateUncalibratedCameraPpfd({mean:160,exposureTime:100,iso:100,aperture:2,nearWhiteFraction:0,spectrumFactor:spectrumFactorForSource('red-blue')});
 assert(blurpleEstimate?.method==='brightness'&&blurpleEstimate.ppfd>0);
 const framesBySource={
  sun:[188,204,228],
  'led-white':[214,210,198],
  'red-blue':[176,26,196],
  hps:[230,136,24],
  cmh:[228,176,126],
  fluorescent:[150,196,168]
 };
 for(const [id,rgb] of Object.entries(framesBySource)){
  const rgba=new Uint8ClampedArray(16*16*4);
  for(let i=0;i<rgba.length;i+=4){rgba[i]=rgb[0];rgba[i+1]=rgb[1];rgba[i+2]=rgb[2];rgba[i+3]=255}
  const detected=classifyLightSource(analyzeFrameChromaticity(rgba,16,16),{whiteBalanceLocked:true});
  assert(detected?.id===id&&detected.label&&detected.status==='camera-source-heuristic');
 }
 const white=new Uint8ClampedArray(16*16*4);
 for(let i=0;i<white.length;i+=4){white[i]=214;white[i+1]=210;white[i+2]=198;white[i+3]=255}
 const unlocked=classifyLightSource(analyzeFrameChromaticity(white,16,16),{whiteBalanceLocked:false});
 assert(unlocked?.id==='led-white'&&unlocked.lowConfidence===true);
 const plan=planCameraHandshake({whiteBalanceMode:['manual','continuous'],exposureMode:['continuous','manual'],colorTemperature:{min:2800,max:6500}},{});
 assert(plan.lockWhiteBalance&&plan.requestContinuousExposure&&plan.colorTemperature===5000);
 const confirmed=confirmCameraHandshake(plan,{whiteBalanceMode:'manual',exposureTime:100,iso:120});
 assert(confirmed.whiteBalanceLocked&&confirmed.exposureReported&&confirmed.status==='camera-handshake-confirmed');
 const limited=confirmCameraHandshake(planCameraHandshake({},{}),{});
 assert(limited.status==='camera-handshake-limited'&&limited.exposureReported===false);
}
let count=0;run(value=>{assert.ok(value,'optical assertion '+(count+1));count++});console.log(count+' optical assertions passed');
