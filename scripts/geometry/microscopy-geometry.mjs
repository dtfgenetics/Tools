import OpenSeadragon from './vendor/openseadragon/namespace.mjs';
import './vendor/openseadragon/point.mjs';
import './vendor/openseadragon/rectangle.mjs';
const {Point, Rect}=OpenSeadragon;
function finite(value,label){if(typeof value!=='number'||!Number.isFinite(value))throw new TypeError(label+' must be finite');return value;}
function positive(value,label){if(finite(value,label)<=0)throw new RangeError(label+' must be positive');return value;}
function unit(value,label){if(finite(value,label)<0||value>1)throw new RangeError(label+' must be in [0,1]');return value;}
function pixel(point,width,height){return new Point(unit(point.x,'x')*positive(width,'width'),unit(point.y,'y')*positive(height,'height'));}
export function regionContains(region,point,imageWidth,imageHeight){
 const a=pixel(region,imageWidth,imageHeight);
 const b=pixel({x:unit(region.x+positive(region.width,'region width'),'right'),y:unit(region.y+positive(region.height,'region height'),'bottom')},imageWidth,imageHeight);
 return new Rect(a.x,a.y,b.x-a.x,b.y-a.y).containsPoint(pixel(point,imageWidth,imageHeight));
}
export function measureMicrometers(a,b,{width,height,umPerPixelX,umPerPixelY}){
 const start=pixel(a,width,height), end=pixel(b,width,height);
 const dx=positive(umPerPixelX,'umPerPixelX'),dy=positive(umPerPixelY,'umPerPixelY');
 return new Point(start.x*dx,start.y*dy).distanceTo(new Point(end.x*dx,end.y*dy));
}

const lengthUnits=new Map([['m',1],['mm',1e-3],['um',1e-6],['nm',1e-9]]);
export function convertLength(value,from,to){
 finite(value,'length');
 if(!lengthUnits.has(from)||!lengthUnits.has(to))throw new RangeError('Unsupported length unit');
 const result=value*(lengthUnits.get(from)/lengthUnits.get(to));
 return finite(result,'converted length');
}
export function validateMicroscopyCalibration(input,{relativeTolerance=.02}={}){
 unit(relativeTolerance,'relativeTolerance');
 const {pixelWidth,pixelHeight,fieldWidth,fieldUnit,barLength,barUnit,barPixels}=input;
 for(const [value,label] of [[pixelWidth,'pixelWidth'],[pixelHeight,'pixelHeight']]){
  positive(value,label);
  if(!Number.isSafeInteger(value))throw new RangeError(label+' must be a safe integer');
 }
 const width=positive(convertLength(positive(fieldWidth,'fieldWidth'),fieldUnit,'um'),'field width in um');
 const length=positive(convertLength(positive(barLength,'barLength'),barUnit,'um'),'bar length in um');
 positive(barPixels,'barPixels');
 const umPerPixel=positive(width/pixelWidth,'umPerPixel');
 const expectedBarPixels=positive(length/umPerPixel,'expectedBarPixels');
 const relativeError=finite(Math.abs(barPixels-expectedBarPixels)/expectedBarPixels,'relativeError');
 return {ok:barPixels<=pixelWidth&&expectedBarPixels<=pixelWidth&&relativeError<=relativeTolerance,umPerPixel,expectedBarPixels,relativeError,physicalCalibrationVerified:false};
}
