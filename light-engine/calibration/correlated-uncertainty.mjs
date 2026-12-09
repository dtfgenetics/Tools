// Relative uncertainty with explicitly supplied correlations and sensitivities.
const kinds=["reference","repeatability","fit","spectralMismatch","angularResponse","drift"];
const num=(x,a,b)=>typeof x==="number"&&Number.isFinite(x)&&x>=a&&x<=b;
const evidence=x=>typeof x==="string"&&x.trim().length>0&&x.length<=1000;
export function correlatedUncertaintyBudget(input){
 if(!input||input.schema!=="thc-light-correlated-uncertainty@1"||!num(input.value,0,1e9)||!num(input.coverageFactor,1,3)||
 !evidence(input.modelEvidence)||!evidence(input.correlationEvidence)||!Array.isArray(input.components)||input.components.length!==6||
 !Array.isArray(input.correlation)||input.correlation.length!==6)return null;
 const c=Array.from(input.components);
 if(c.some((v,i)=>!v||v.kind!==kinds[i]||!evidence(v.evidence)||!num(v.standardRelativeUncertainty,Number.MIN_VALUE,1)||
 !num(v.sensitivityCoefficient,-100,100)))return null;
 const r=Array.from(input.correlation);
 if(r.some(row=>!Array.isArray(row)||row.length!==6||Array.from(row).some(v=>!num(v,-1,1))))return null;
 for(let i=0;i<6;i++)for(let j=0;j<6;j++)if(r[i][j]!==r[j][i]||(i===j&&r[i][j]!==1))return null;
 const L=Array.from({length:6},()=>Array(6).fill(0)),D=Array(6).fill(0),tol=1e-12;
 for(let i=0;i<6;i++){
  L[i][i]=1;
  for(let j=0;j<i;j++){
   let a=r[i][j];for(let k=0;k<j;k++)a-=L[i][k]*L[j][k]*D[k];
   if(D[j]<=tol){if(Math.abs(a)>tol)return null;L[i][j]=0}else L[i][j]=a/D[j];
  }
  let d=r[i][i];for(let k=0;k<i;k++)d-=L[i][k]**2*D[k];
  if(!Number.isFinite(d)||d< -tol)return null;D[i]=Math.max(0,d);
 }
 const u=c.map(v=>v.standardRelativeUncertainty*v.sensitivityCoefficient),independent=Math.hypot(...u);
 const variance=D.reduce((sum,d,j)=>sum+d*(u.slice(j).reduce((s,v,i)=>s+v*L[i+j][j],0))**2,0);
 const combined=Math.sqrt(variance),expanded=combined*input.coverageFactor,absolute=expanded*input.value;
 if(!Number.isFinite(absolute)||!Number.isFinite(combined))return null;
 return {schema:"thc-light-correlated-uncertainty-report@1",status:"conditional-budget-not-certified",
 independentStandardRelative:independent,combinedStandardRelative:combined,expandedRelative:expanded,expandedAbsolute:absolute,
 coverageFactor:input.coverageFactor,coverageProbability:null,runtimeActivationPermitted:false};
}
