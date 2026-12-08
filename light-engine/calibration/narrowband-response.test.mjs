import assert from 'node:assert/strict';
import {characterizeNarrowband,characterizeSpectralSweep} from './narrowband-response.mjs';
const spectrum=(center,width=5,amplitude=1)=>Array.from({length:501},(_,i)=>({nm:350+i,wattsPerM2PerNm:amplitude*Math.max(0,1-Math.abs(350+i-center)/width)}));
const s=characterizeNarrowband(spectrum(550),550);
assert.ok(Math.abs(s.centroidNm-550)<1e-9);assert.ok(Math.abs(s.fwhmNm-5)<1e-9);assert.ok(Math.abs(s.totalWattsPerM2-5)<1e-12);assert.equal(s.passesProvisionalScreen,true);
assert.equal(characterizeNarrowband(spectrum(550,30),550).passesProvisionalScreen,false);
assert.equal(characterizeNarrowband(spectrum(555),550).passesProvisionalScreen,false);
assert.equal(characterizeNarrowband(spectrum(550).slice(1),550),null);
assert.equal(characterizeNarrowband(spectrum(550).filter((_,i)=>i<10||i>12),550),null);
assert.equal(characterizeNarrowband(spectrum(550,5,0),550),null);
assert.equal(characterizeNarrowband(spectrum(550).map((p,i)=>({...p,wattsPerM2PerNm:p.wattsPerM2PerNm+spectrum(600)[i].wattsPerM2PerNm})),550),null);
const cap=(id,nm,level=20)=>({captureId:'cap-'+id,nominalNm:nm,sameSetupConfirmed:true,
 referenceSpectrum:{schema:'thc-light-spectral-irradiance@1',kind:'absolute-spectral-irradiance',units:'W/m2/nm',referenceInstrument:'lab',referenceCalibrationId:'cert',samples:spectrum(nm)},
 series:{schema:'thc-light-raw-series@1',status:'uncalibrated',frameCount:10,frames:Array.from({length:10},(_,i)=>({
 schema:'thc-light-raw-diagnostic@1',status:'uncalibrated',basis:'relative-raw-parity-counts',manufacturer:'synthetic',deviceModel:'fixture',buildId:'test',firmwareFingerprint:'test/fingerprint',cameraId:'0',width:4,height:4,cfa:0,actualIso:100,requestedIso:100,actualExposureNs:10000000,requestedExposureNs:10000000,whiteLevel:1023,sequence:i+1,timestampNs:String(id*1000000000+i*10000000),parityMean:Array(4).fill(64+level*10),dynamicBlackLevelReported:[64,64,64,64],parityClippedFraction:[0,0,0,0],paritySampleCount:[4,4,4,4],fullArrayParityAligned:true}))}});
const corpus={schema:'thc-light-narrowband-sweep@1',physicalUnitId:'synthetic',diffuserId:'none',geometryId:'fixed',referenceInstrument:'lab',referenceCalibrationId:'cert',fixedOpticsConfirmed:true,sameSpectralPlaneConfirmed:true,captures:[cap(1,450),cap(2,450),cap(3,550),cap(4,550),cap(5,650),cap(6,650)]};
const report=characterizeSpectralSweep(corpus);assert.ok(report);assert.equal(report.points.length,3);assert.ok(Math.abs(report.points[0].perSiteCountsPerSecondPerWattM2[0]-4000)<1e-8);assert.equal(report.repeatabilityPassed,true);assert.equal(report.calibrationActivated,false);
const replace=(i,c)=>({...corpus,captures:corpus.captures.map((x,j)=>i===j?c:x)});
assert.equal(characterizeSpectralSweep({...corpus,fixedOpticsConfirmed:false}),null);
assert.equal(characterizeSpectralSweep(replace(1,corpus.captures[0])),null);
assert.equal(characterizeSpectralSweep(replace(1,cap(7,450))),null);
assert.equal(characterizeSpectralSweep(replace(1,{...cap(2,450),nominalNm:460})),null);
assert.equal(characterizeSpectralSweep({...corpus,captures:corpus.captures.slice(0,5)}),null);
assert.equal(characterizeSpectralSweep(replace(1,cap(2,450,30))).repeatabilityPassed,false);
assert.equal(characterizeSpectralSweep(replace(1,{...cap(2,450),referenceSpectrum:{...cap(2,450).referenceSpectrum,referenceCalibrationId:'different'}})),null);
const bad=cap(2,450);bad.series.frames[0].firmwareFingerprint='other';
assert.equal(characterizeSpectralSweep(replace(1,bad)),null);
console.log('23 narrowband-source and camera response regression assertions passed');
