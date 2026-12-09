// Independent integrity diagnostics only. No upstream GPL source imported.
const header="time,wavelength,power,f1,f2,f3,f4,f5,f6,f7,f8,clear,nir";
export function inspectSweep(text,expectedRows=925){
 if(typeof text!=="string"||text.length>200000)throw Error("Invalid sweep size");
 const lines=text.trimEnd().split(/\r?\n/);
 if(lines.shift()!==header||lines.length!==expectedRows)throw Error("Unexpected sweep schema or row count");
 const times=new Set(),wavelengths=new Map(),maxCounts=Array(10).fill(0);
 let minPower=Infinity,maxPower=0;
 for(const line of lines){
  const fields=line.split(",");
  if(fields.length!==13||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{1,6}$/.test(fields[0])||times.has(fields[0]))throw Error("Invalid or repeated timestamp");
  times.add(fields[0]);
  if(fields.slice(1).some(x=>x.trim()===""||!Number.isFinite(Number(x))))throw Error("Invalid numeric field");
  const wave=Number(fields[1]),power=Number(fields[2]),counts=fields.slice(3).map(Number);
  if(!Number.isInteger(wave)||wave<350||wave>1200||power<=0||counts.some(x=>!Number.isInteger(x)||x<0||x>65535))throw Error("Invalid sweep observation");
  minPower=Math.min(minPower,power);maxPower=Math.max(maxPower,power);
  wavelengths.set(wave,(wavelengths.get(wave)||0)+1);
  counts.forEach((x,i)=>maxCounts[i]=Math.max(x,maxCounts[i]));
 }
 const ordered=[...wavelengths.keys()].sort((a,b)=>a-b);
 return {rows:lines.length,uniqueWavelengths:ordered.length,wavelengthRangeNm:[ordered[0],ordered.at(-1)],
  minimumObservationsPerWavelength:Math.min(...wavelengths.values()),maximumObservationsPerWavelength:Math.max(...wavelengths.values()),
  recordedPowerRange:[minPower,maxPower],maxRawCountsByChannel:maxCounts,physicalDeviceValidated:false};
}
