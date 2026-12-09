// Conditional relative spectral forward model; no absolute camera calibration.
const wavelengths=Array.from({length:81},(_,i)=>380+5*i);
const finite=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
export function readRelative(source,channels){
 const h=source?.header,s=source?.spectral_data;
 if(h?.license!=="Apache-2.0"||s?.units!=="relative"||JSON.stringify(s?.index?.main)!==JSON.stringify(channels))throw Error("Unsupported spectral source");
 const data=s.data?.main;
 if(!data||Object.keys(data).length!==81)throw Error("Expected exact 380–780 nm grid");
 return wavelengths.map(n=>{
  const v=data[String(n)];
  if(!Array.isArray(v)||v.length!==channels.length||Array.from(v).some(x=>!finite(x)||x>1e9))throw Error("Invalid spectral sample at "+n);
  return [...v];
 });
}
function integrate(a){return a.reduce((sum,v,i)=>sum+v*(i===0||i===a.length-1?2.5:5),0)}
export function relativeResponse(camera,source){
 if(!Array.isArray(camera)||camera.length!==81||!Array.isArray(source)||source.length!==81||
    Array.from(camera).some(v=>!Array.isArray(v)||v.length!==3||Array.from(v).some(x=>!finite(x)||x>1e9))||
    Array.from(source).some(v=>!finite(v)||v>1e9))throw Error("Invalid model input");
 // Integrate only 400–700 nm, scale relative energy spectrum by its wavelength-weighted integral.
 // This creates equal modeled photon dose under the energy-response assumption, not real irradiance.
 const start=4,end=65;
 const par=source.slice(start,end),lambda=wavelengths.slice(start,end);
 const norm=integrate(par.map((v,i)=>v*lambda[i]));
 if(!(norm>0)||!Number.isFinite(norm))throw Error("No modeled PAR input");
 const rgb=[0,1,2].map(c=>integrate(par.map((v,i)=>v*camera[start+i][c]))/norm);
 const total=rgb.reduce((s,v)=>s+v,0);
 if(!(total>0)||!Number.isFinite(total))throw Error("No modeled camera response");
 return {relativeChannels:rgb,relativeSum:total,channelShares:rgb.map(v=>v/total)};
}
export function compareSpectra(camera,sources){
 const baseline=relativeResponse(camera,Array(81).fill(1));
 return Object.entries(sources).map(([name,spectrum])=>{
  const r=relativeResponse(camera,spectrum);
  return {name,responseRatioToFlat: r.relativeSum/baseline.relativeSum,channelShares:r.channelShares};
 });
}
export function gaussian(center,width=10){
 if(!Number.isFinite(center)||center<400||center>700||!Number.isFinite(width)||width<=0)throw Error("Invalid synthetic spectrum");
 return wavelengths.map(n=>Math.exp(-0.5*((n-center)/width)**2));
}
