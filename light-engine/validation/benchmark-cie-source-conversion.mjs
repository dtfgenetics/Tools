// Research-only source conversion from publisher-pinned CIE spectra and FROST measured irradiance.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadOfficialTable,integrateObserverSpectrum,CIE_TABLES} from '../calibration/spectral-reference.mjs';
import {spectralPhotonFlux} from '../calibration/core.mjs';

const specs=[
 {file:'CIE_std_illum_D65.csv',doi:'10.25039/CIE.DS.hjfjmt59',sha256:'e76f210bffff3d552ef7113025da5f325d5dfec200dd4b878b1a2f3a507032cb',first:300,last:830,step:1,names:['D65']},
 {file:'CIE_std_illum_A_1nm.csv',doi:'10.25039/CIE.DS.8jsxjrsn',sha256:'61ef23fe146b8b665c74706717ab28cec7db6c9022993490bdc71991f43cb59b',first:300,last:830,step:1,names:['A']},
 {file:'CIE_illum_LEDs.csv',doi:'10.25039/CIE.DS.vgssnyfg',sha256:'6147313bd1ec570ef308df222e1fe1e58115fde1ad0a7d4ba91fb9dcb776b267',first:380,last:780,step:5,names:['LED-B1','LED-B2','LED-B3','LED-B4','LED-B5','LED-BH1','LED-RGB1','LED-V1','LED-V2']}
];
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const digest=b=>createHash('sha256').update(b).digest('hex');
function parse(bytes,spec){
 if(digest(bytes)!==spec.sha256)throw Error('Source checksum mismatch: '+spec.file);
 const rows=bytes.toString('utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(s=>{
  const a=s.split(',');if(a.some(x=>!x.trim()))throw Error('Missing CSV field');return a.map(Number);
 });
 if(rows.length!==(spec.last-spec.first)/spec.step+1||
 rows.some((r,i)=>r.length!==1+spec.names.length||r[0]!==spec.first+i*spec.step||r.some(v=>!valid(v))))
  throw Error('Invalid published grid: '+spec.file);
 return rows;
}

// CIE LED table specifies zero extrapolation. Integrate the measured/modelled
// support exactly instead of introducing fictitious ramps at 379 and 781 nm.
function luxOverSupport(samples,observer){
 if(!Array.isArray(samples)||samples.length<2||samples.length>10000||samples.some((s,i)=>!Number.isInteger(s.nm)||
   !valid(s.wattsPerM2PerNm)||(i>0&&(s.nm<=samples[i-1].nm||s.nm-samples[i-1].nm>5)))||
    samples[0].nm<360||samples.at(-1).nm>830)return null;
 let sum=0;
 for(let i=1;i<samples.length;i++){
  const a=samples[i-1],b=samples[i],y=n=>a.wattsPerM2PerNm+(b.wattsPerM2PerNm-a.wattsPerM2PerNm)*(n-a.nm)/(b.nm-a.nm);
  for(let n=a.nm;n<b.nm;n++){
   const p=observer[n-360][0],q=observer[n+1-360][0],x=y(n),z=y(n+1);
   sum+=(2*p*x+p*z+q*x+2*q*z)/6;
  }
 }
 return 683*sum;
}
function ratio(samples,observer){
 const lux=luxOverSupport(samples,observer),ppfd=spectralPhotonFlux(samples);
 if(!Number.isFinite(lux)||lux<=0||!Number.isFinite(ppfd)||ppfd<=0)return null;
 return {lux,ppfd,ppfdPerLux:ppfd/lux,ppfdAt10000Lux:10000*ppfd/lux};
}
function run(dir,frostPath){
 const observer=loadOfficialTable('photopic',readFileSync(dir+'/'+CIE_TABLES.photopic.file));
 if(!observer)throw Error('Invalid official observer');
 const old=JSON.parse(readFileSync(new URL('../calibration/data/led-presets.json',import.meta.url),'utf8'));
 const profiles=[];
 for(const spec of specs){
  const rows=parse(readFileSync(dir+'/'+spec.file),spec);
  for(const [j,id] of spec.names.entries()){
   const samples=rows.filter(r=>r[0]>=360&&r[0]<=830).map(r=>({nm:r[0],wattsPerM2PerNm:r[j+1]}));
   const result=ratio(samples,observer);
   if(!result)throw Error('Invalid illuminant: '+id);
   const prior=old.profiles.find(p=>p.id===id)?.ppfdPerLux??(id==='D65'?.0185:null);
   profiles.push({id,doi:spec.doi,sourceSha256:spec.sha256,sourceKind:'representative-relative-illuminant',
    ppfdPerLux:result.ppfdPerLux,ppfdAt10000Lux:result.ppfdAt10000Lux,priorFactor:prior,
    priorFactorErrorPercent:prior===null?null:100*(prior/result.ppfdPerLux-1)});
  }
 }
 const frost=JSON.parse(readFileSync(frostPath,'utf8'));
 if(frost.schema!=='thc-frost-optical-curves@1'||frost.archiveSha256!=='c37885752c2f7105a542313ab6f775ad01f615d5c70bca0643e89d0bc749c25b')
   throw Error('Invalid FROST provenance');
 const table=frost.tables.fieldSpecIrradiance;
 if(table.origin!=='measured-ASD-FieldSpec'||table.sourceValueUnit!=='W/m2/nm')throw Error('Invalid spectrum units');
 const measured=table.channelNames.map((id,i)=>{
  const samples=table.rows.filter(r=>r.wavelengthNm>=360&&r.wavelengthNm<=830)
    .map(r=>({nm:r.wavelengthNm,wattsPerM2PerNm:r.values[i]}));
  if(samples[0]?.nm!==360||samples.at(-1)?.nm!==830)return {id,status:'incomplete-spectrum'};
  const result=ratio(samples,observer);
  if(!result)return {id,status:'invalid-spectrum'};
  const independentLux=integrateObserverSpectrum(samples,observer)?.[0]*683;
  if(!Number.isFinite(independentLux)||Math.abs(result.lux-independentLux)>1e-9*Math.max(1,result.lux))
   throw Error('Photometric integration disagreement');
  return {id,status:'numerical-agreement',sourceKind:'measured-spectral-irradiance',...result,
   priorDaylightFactor:.0185,priorDaylightFactorErrorPercent:100*(.0185/result.ppfdPerLux-1)};
 });
 return {schema:'thc-light-source-conversion-audit@1',status:'spectral-model-comparison-not-device-calibration',
  attribution:'CIE 2018/2019, International Commission on Illumination, Vienna, AT; adapted spectral ratios',
  license:'CC-BY-SA-4.0',observerDoi:CIE_TABLES.photopic.doi,
  profiles,measuredFrost:{doi:frost.doi,license:'CC-BY-4.0',observations:measured},
  physicalAccuracyVerified:false,runtimeActivationPermitted:false};
}
function selfTest(){
 const observer=Array.from({length:471},()=>[1]);
 const s=Array.from({length:95},(_,i)=>({nm:360+5*i,wattsPerM2PerNm:1}));
 assert.equal(luxOverSupport(s,observer),683*470);
 const r=ratio(s,observer);assert.ok(r.ppfdPerLux>0);
 assert.ok(Math.abs(ratio(s.map(x=>({...x,wattsPerM2PerNm:x.wattsPerM2PerNm*3})),observer).ppfdPerLux-r.ppfdPerLux)<1e-12);
 assert.equal(ratio(s.filter((_,i)=>i!==10),observer),null);
 assert.equal(ratio(s.map((x,i)=>i===20?{...x,wattsPerM2PerNm:null}:x),observer),null);
 assert.equal(luxOverSupport(s.filter(x=>x.nm>=380&&x.nm<=780),observer),683*400);
 const spec={file:'fixture',sha256:digest(Buffer.from('400,1\n405,2')),first:400,last:405,step:5,names:['a']};
 assert.deepEqual(parse(Buffer.from('400,1\n405,2'),spec),[[400,1],[405,2]]);
 assert.throws(()=>parse(Buffer.from('400,1\n405,3'),spec));
 console.log('Source conversion: exact integration, scale invariance, missing/invalid spectra and checksum rejection passed.');
}
if(process.argv[2]==='--self-test')selfTest();
else if(process.argv.length===4)console.log(JSON.stringify(run(process.argv[2],process.argv[3])));
else throw Error('Usage: benchmark-cie-source-conversion.mjs <CIE directory> <FROST optical curves>');
