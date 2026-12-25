import assert from 'node:assert/strict';
import {airVpd,dewPoint,dliFromPpfd,leafVpd,ppfdFromDli,saturationVaporPressure} from '../site/public-route-patch/assets/thc-cultivation-math-v1.mjs';
import {optimizeRecipe} from '../site/public-route-patch/assets/thc-fertigation-solver-v1.mjs';
import {auditFertigationRecipe} from '../site/public-route-patch/assets/thc-fertigation-audit-v1.mjs';
import {calculateStableLight,calculateSurveyLight,dliRangeForMap} from '../site/public-route-patch/assets/thc-light-lab-math-v1.mjs';

const near=(actual,expected,tol=1e-6)=>assert.ok(Math.abs(actual-expected)<=tol,`${actual} != ${expected}`);

// Cultivation math: RH=0 is valid for VPD (dry air), but not for dew point.
near(airVpd(25,0),saturationVaporPressure(25));
near(leafVpd(25,0,25),saturationVaporPressure(25));
assert.throws(()=>airVpd(25,-1),RangeError);
assert.throws(()=>airVpd(25,101),RangeError);
assert.throws(()=>dewPoint(25,0),RangeError);
near(dewPoint(25,0.5),-41.74,0.02);

// Saturation vapor pressure domain is -60..80 °C inclusive.
assert.ok(Number.isFinite(saturationVaporPressure(-60)));
assert.ok(Number.isFinite(saturationVaporPressure(80)));
assert.throws(()=>saturationVaporPressure(-60.01),RangeError);
assert.throws(()=>saturationVaporPressure(80.01),RangeError);
assert.throws(()=>airVpd(81,50),RangeError);

// Photoperiod: dliFromPpfd allows 0..24 h, ppfdFromDli requires >0 and <=24 h.
near(dliFromPpfd(500,0),0);
near(dliFromPpfd(500,24),43.2);
near(ppfdFromDli(43.2,24),500);
assert.throws(()=>dliFromPpfd(500,24.01),RangeError);
assert.throws(()=>ppfdFromDli(43.2,24.01),RangeError);
assert.throws(()=>ppfdFromDli(43.2,0),RangeError);

// Solver: a coupled macro+trace product must trade off in relative terms.
// 100 L, N 150 / Fe 2, one 15% N + 0.1% Fe product (1.5 mg/L N and
// 0.01 mg/L Fe per gram) optimises at 120 g -> N 180, Fe 1.2.
const coupled=optimizeRecipe({volumeL:100,targets:{N:150,Fe:2},products:[{N:15,Fe:0.1}]});
near(coupled.amounts[0],120,1e-3);
near(coupled.achieved.N,180,1e-3);
near(coupled.achieved.Fe,1.2,1e-3);
// weightedRmsPct is over positive fitted targets only (N +20%, Fe -40%).
near(coupled.weightedRmsPct,Math.sqrt((0.2**2+0.4**2)/2)*100,1e-3);

// Decoupled Fe product hits both targets exactly.
const decoupled=optimizeRecipe({volumeL:100,targets:{N:150,Fe:2},products:[{N:15},{Fe:1}]});
near(decoupled.amounts[0],100,1e-3);
near(decoupled.amounts[1],20,1e-3);
near(decoupled.achieved.N,150,1e-3);
near(decoupled.achieved.Fe,2,1e-3);
near(decoupled.weightedRmsPct,0,1e-3);

// Zero trace targets are the unspecified default, not intent: they must not
// collapse the dose away from the nitrogen target.
const zeroTrace=optimizeRecipe({volumeL:100,targets:{N:150,Fe:0,Mn:0,Zn:0,Cu:0,B:0,Mo:0},products:[{N:15,Fe:0.1}]});
near(zeroTrace.amounts[0],100,1e-3);
near(zeroTrace.achieved.N,150,1e-3);
near(zeroTrace.weightedRmsPct,0,1e-3);
const unspecifiedTrace=optimizeRecipe({volumeL:100,targets:{N:150},products:[{N:15,Fe:0.1}]});
near(unspecifiedTrace.amounts[0],100,1e-3);

// Audit: source water above a zero target is info, not a block, and the
// zero goal is skipped by the target-miss check.
const zeroTarget=auditFertigationRecipe({volumeL:100,sourceWater:{Fe:1.5},targets:{N:150,Fe:0},products:[{N:15}]});
assert.equal(zeroTarget.blocked,false);
assert.equal(zeroTarget.ok,true);
assert.ok(zeroTarget.issues.some(x=>x.code==='source-exceeds-target'&&x.element==='Fe'&&x.severity==='info'));
assert.ok(!zeroTarget.issues.some(x=>x.code==='target-miss'&&x.element==='Fe'));
near(zeroTarget.result.amounts[0],100,1e-3);

// Source water above a positive target still blocks.
const positiveTarget=auditFertigationRecipe({volumeL:100,sourceWater:{Fe:3},targets:{Fe:2},products:[{Fe:1}]});
assert.equal(positiveTarget.blocked,true);
assert.equal(positiveTarget.result,null);
assert.ok(positiveTarget.issues.some(x=>x.code==='source-exceeds-target'&&x.element==='Fe'&&x.severity==='error'));

// Small (trace) goals use a capped absolute tolerance, so a total B miss warns
// instead of hiding inside the default 2 mg/L absolute tolerance.
const boronMiss=auditFertigationRecipe({volumeL:100,targets:{B:0.3},products:[{B:0.6}],amounts:[0]});
assert.equal(boronMiss.blocked,false);
assert.equal(boronMiss.ok,false);
assert.ok(boronMiss.issues.some(x=>x.code==='target-miss'&&x.element==='B'&&x.severity==='warning'));
const boronNear=auditFertigationRecipe({volumeL:100,targets:{B:0.3},products:[{B:0.6}],amounts:[0.29/0.06]});
assert.ok(!boronNear.issues.some(x=>x.code==='target-miss'&&x.element==='B'));

// Macro tolerance is preserved: goals >=10 keep max(absolute, relative*goal).
const macroAbs=auditFertigationRecipe({volumeL:100,targets:{N:10},products:[{N:15}],amounts:[8.5/1.5]});
assert.ok(!macroAbs.issues.some(x=>x.code==='target-miss'&&x.element==='N'));
const macroRel=auditFertigationRecipe({volumeL:100,targets:{N:150},products:[{N:15}],amounts:[143/1.5]});
assert.ok(!macroRel.issues.some(x=>x.code==='target-miss'&&x.element==='N'));
const macroMiss=auditFertigationRecipe({volumeL:100,targets:{N:150},products:[{N:15}],amounts:[140/1.5]});
assert.ok(macroMiss.issues.some(x=>x.code==='target-miss'&&x.element==='N'));

// Round 2: 0 light-hours is valid (DLI 0); required PPFD needs hours > 0.
near(calculateStableLight({ppfd:500,hours:0,targetDli:30}).dli,0);
assert.equal(calculateStableLight({ppfd:500,hours:0,targetDli:30}).requiredPpfd,null);
near(calculateStableLight({ppfd:0,hours:12,targetDli:30}).requiredPpfd,30/(12*0.0036),0.01);
near(calculateSurveyLight({ppfd:'500',hours:'0'}).dli,0);
assert.equal(calculateSurveyLight({ppfd:'',hours:'12'}).dli,null);
near(dliRangeForMap([400,600],0).max,0);

console.log('Grow tools audit fixes (core) passed.');
