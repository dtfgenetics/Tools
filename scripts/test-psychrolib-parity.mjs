import assert from 'node:assert/strict';
import p from './reference/psychrolib.cjs';
import {leafVpd} from '../site/public-route-patch/assets/thc-cultivation-math-v1.mjs';
p.SetUnitSystem(p.SI);
let count=0,maxError=0;
for(let air=5;air<=45;air++){
  for(let rh=10;rh<=100;rh+=10){
    for(const offset of [-3,0,3]){
      const leaf=air+offset;
      const expected=(p.GetSatVapPres(leaf)-p.GetVapPresFromRelHum(air,rh/100))/1000;
      const actual=leafVpd(air,rh,leaf);
      const error=Math.abs(actual-expected);
      maxError=Math.max(maxError,error);
      assert.ok(error<=0.03,JSON.stringify({air,rh,leaf,actual,expected,error}));
      count++;
    }
  }
}
console.log({count,maxError});
