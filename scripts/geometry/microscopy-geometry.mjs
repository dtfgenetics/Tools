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

const lengthUnits=new Map([['m',1],['cm',1e-2],['mm',1e-3],['um',1e-6],['nm',1e-9]]);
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

export function validateMicroscopyScale(record,options={}){
 const errors=[],warnings=[];
 const fail=(code,message)=>errors.push({code,message});
 const report=applicable=>({ok:errors.length===0,errors,warnings,applicable,version:'1.0.1',physicalCalibrationVerified:false});
 const pos=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 if(!obj(record)){fail('INVALID_RECORD','record must be an object');return report(false);}
 if(!obj(options)){fail('INVALID_OPTIONS','options must be an object');return report(false);}
 let relative=options.relativeTolerance===undefined?.02:options.relativeTolerance,absolute=options.absoluteTolerance===undefined?1e-9:options.absoluteTolerance;
 if(!Number.isFinite(relative)||relative<0||relative>1){fail('INVALID_TOLERANCE','invalid scale tolerance');fail('INVALID_RELATIVE_TOLERANCE','relative tolerance must be finite in [0,1]');relative=.02;}
 if(!Number.isFinite(absolute)||absolute<0){fail('INVALID_TOLERANCE','invalid scale tolerance');fail('INVALID_ABSOLUTE_TOLERANCE','absolute tolerance must be finite and nonnegative');absolute=1e-9;}
 const {magnification,pixelSizeUm:p,imagePixels:img,fieldOfViewUm:fov,scaleBar:bar}=record;
 const applicable=[magnification,p,img,fov,bar].some(v=>v!=null);
 if(magnification!=null&&!pos(magnification))fail('INVALID_MAGNIFICATION','positive magnification required');
 if(p!=null&&!pos(p))fail('INVALID_PIXEL_SIZE','positive pixel size required');
 const validImage=obj(img)&&['width','height'].every(k=>Number.isSafeInteger(img[k])&&img[k]>0);
 const validFov=obj(fov)&&['width','height'].every(k=>pos(fov[k]));
 const validBar=obj(bar)&&pos(bar.pixels)&&pos(bar.labelUm);
 if(img!=null&&!validImage)fail('INVALID_IMAGE_PIXELS','positive safe integer image dimensions required');
 if(fov!=null&&!validFov)fail('INVALID_FIELD_OF_VIEW','positive field dimensions required');
 if(bar!=null&&!validBar)fail('INVALID_SCALE_BAR','positive bar dimensions required');
 const compare=(actual,expected,code)=>{
  if(!pos(expected)){fail('INVALID_SCALE_ARITHMETIC','scale arithmetic overflow or underflow');fail('OVERFLOW_IN_CALCULATION','invalid derived scale');return;}
  if(!Number.isFinite(Math.abs(actual-expected))||!Number.isFinite(expected*relative)){fail('OVERFLOW_IN_CALCULATION','invalid delta or tolerance');return;}
  if(Math.abs(actual-expected)>Math.max(absolute,expected*relative))fail(code,'inconsistent scale dimensions');
 };
 if(validImage&&validFov&&pos(p))for(const k of ['width','height'])compare(fov[k],img[k]*p,'FIELD_OF_VIEW_MISMATCH');
 if(validBar&&pos(p))compare(bar.labelUm,bar.pixels*p,'SCALE_BAR_MISMATCH');
 if(validBar&&validImage&&bar.pixels>img.width)fail('SCALE_BAR_OUTSIDE_IMAGE','horizontal bar exceeds image width');
 if(applicable&&!pos(p))warnings.push({code:'SCALE_NOT_VERIFIED',message:'pixel size unavailable; scale consistency not established'});
 return report(applicable);
}
export function validateMicroscopyScaleBatch(records,options={}){
 const errors=[],warnings=[],reports=[];
 if(!Array.isArray(records))return {ok:false,errors:[{code:'INVALID_INPUT',message:'records must be an array'}],warnings,reports,version:'1.0.1'};
 for(let index=0;index<records.length;index++){
  const record=records[index],id=record?.id??null,r=validateMicroscopyScale(record,options);
  reports.push({index,id,...r});
  errors.push(...r.errors.map(e=>({index,id,...e})));
  warnings.push(...r.warnings.map(e=>({index,id,...e})));
 }
 return {ok:errors.length===0,errors,warnings,reports,version:'1.0.1'};
}
