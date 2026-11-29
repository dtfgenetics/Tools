const assert = require('node:assert/strict');
const p = require('./psychrolib.cjs');
p.SetUnitSystem(p.SI);
assert.ok(Math.abs(p.GetTDewPointFromRelHum(25,.8)-21.3094)<.01);
for (const t of [10,20,25,30,40]) {
  const sat=p.GetSatVapPres(t);
  for (const rh of [.2,.5,.8,1]) {
    const vap=p.GetVapPresFromRelHum(t,rh);
    assert.ok(Math.abs(vap-sat*rh)<1e-8);
    assert.ok(p.GetTDewPointFromRelHum(t,rh)<=t+0.002);
  }
}
console.log('PsychroLib reference checks passed');
