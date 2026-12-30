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
