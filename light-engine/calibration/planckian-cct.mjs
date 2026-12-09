import {loadOfficialTable} from './spectral-reference.mjs';
export function uvFromXYZ(X,Y,Z){
 if(![X,Y,Z].every(v=>Number.isFinite(v)&&v>=0))return null;
 const max=Math.max(X,Y,Z);if(max===0)return null;
 X/=max;Y/=max;Z/=max;const denominator=X+15*Y+3*Z;
 return {u:4*X/denominator,v:6*Y/denominator};
}

export function blackbodyUv(kelvin,rows){
 if(!Number.isFinite(kelvin)||kelvin<1000||kelvin>50000||!Array.isArray(rows)||rows.length!==471||rows.some(r=>!Array.isArray(r)||r.length!==3||r.some(v=>!Number.isFinite(v)||v<0)))return null;
 // Relative Planck spectral radiance, normalized at 560 nm. Exact SI h*c/k_B in nm K.
 const c2=1.4387768775039338e7,reference=560,normal=Math.expm1(c2/(reference*kelvin)),sum=[0,0,0];
 for(let i=0;i<471;i++){
  const nm=360+i;
  const weight=(i===0||i===470?1:i%2===0?2:4)/3;
  const radiance=(reference/nm)**5*normal/Math.expm1(c2/(nm*kelvin));
  for(let j=0;j<3;j++)sum[j]+=weight*radiance*rows[i][j];
 }
 return uvFromXYZ(...sum);
}

export function nearestPlanckian(target,locus){
 // Search uniformly in reciprocal temperature; refine minimum within neighboring samples.
 // 2000–20000 K is a deliberately conservative supported interval.
 if(!target||!Number.isFinite(target.u)||!Number.isFinite(target.v)||typeof locus!=="function")return null;
 const lower=50,upper=500,n=256,step=(upper-lower)/n;
 const dist=(m)=>{const p=locus(1e6/m);return p&&Number.isFinite(p.u)&&Number.isFinite(p.v)?(p.u-target.u)**2+(p.v-target.v)**2:Infinity;};
 let best=0,error=Infinity;
 for(let i=0;i<=n;i++){const d=dist(lower+i*step);if(d<error){error=d;best=i;}}
 if(!Number.isFinite(error)||best===0||best===n)return {kelvin:null,duv:null,status:"outside-supported-temperature-range"};
 let a=lower+(best-1)*step,b=lower+(best+1)*step;
 for(let i=0;i<48;i++){
  const x=a+(b-a)/3,y=b-(b-a)/3;
  if(dist(x)<dist(y))b=y;else a=x;
 }
 const m=(a+b)/2,k=1e6/m,p=locus(k),left=locus(1e6/(m-.001)),right=locus(1e6/(m+.001));
 if(!p||!left||!right)return null;
 const dx=right.u-left.u,dy=right.v-left.v;
 // With increasing reciprocal temperature, Planckian u increases.
 // The normal (-dy, dx) points toward positive Duv.
 if(dx<=0)return null;
 const sign=Math.sign(-dy*(target.u-p.u)+dx*(target.v-p.v));
 const magnitude=Math.sqrt(dist(m)),duv=sign<0?-magnitude:magnitude;
 if(!Number.isFinite(duv))return null;
 // Use a stricter product policy than the CIE applicability boundary of 0.05.
 if(magnitude>0.02)return {kelvin:null,duv,status:"too-far-from-planckian-locus"};
 return {kelvin:k,duv,status:"experimental-calculated-cct-not-certified"};
}
/** Accept XYZ only from the checksum-verified spectral report, never raw RGB. */
export function computeSpectralCct(report,xyzBytes){
 if(!report||report.schema!=='thc-light-spectral-result@1'||report.status!=='computed-from-supplied-calibrated-spectrum-not-certified'||!report.XYZ)return null;
 const rows=loadOfficialTable('xyz',xyzBytes);
 if(!rows)return null;
 const target=uvFromXYZ(report.XYZ.X,report.XYZ.Y,report.XYZ.Z);
 if(!target)return null;
 const result=nearestPlanckian(target,k=>blackbodyUv(k,rows));
 return result?{...result,coordinates:target,observer:'CIE 1931 2 degree',method:'Planck spectrum numerical search in CIE 1960 uv',supportedKelvin:[2000,20000],maxAbsDuv:0.02}:null;
}
