/**
 * Modeller → WRC 537 bridge (src/app/modeller/wrc-screen.js and local-loads.js).
 * Builds the γ = 5 oracle case as a modeller feature graph (pipe host, solid attachment, weld, load,
 * WRC screen), hands the derived input to the unchanged WRC calculator and requires all 8 points of the
 * frozen independent oracle to 1e-9. Also checks the legacy FE reference keeps the same junction loads.
 * Moved out of wrc-calculator-check.mjs so the empirical checks do not depend on modeller code.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXAMPLE_CASES, calculateWrc537 } from '../src/app/wrc/wrc-calc.js';

const oracle = JSON.parse(readFileSync(new URL('../validation/emp1/wrc537-2013/gamma5-post-authority-physical-oracle-v1.json', import.meta.url))).semanticPayload;

const {createDocument,createEvaluator}=await import('../src/app/modeller/document.js');
const {operations}=await import('../src/app/modeller/analytic-operations.js');
const {wrcScreenPlan}=await import('../src/app/modeller/wrc-screen.js');
const mf=(id,op,params={},inputs=[])=>({id,op,params,inputs});
const original=EXAMPLE_CASES.GAMMA5_ORACLE;
const gp=original.loads;
const model=createDocument([
  mf('section','annulus',{outerRadius:110,thickness:20}),mf('path','line-path',{length:300}),
  mf('host','sweep-annulus',{},['section','path']),mf('body','solid-cylinder',{radius:original.attachmentOutsideDiameter/2,length:70}),
  mf('placed','place-on-surface',{station:80/300,azimuth:0,offset:-10,inclination:0,roll:0},['body','host']),
  mf('trim','trim-exterior',{},['placed','host']),mf('weld','weld-interface',{intent:'external',weldType:'fillet',size:4,tolerance:.001},['trim','host']),
  mf('load','local-load',{frame:'attachment',forceUnit:'N',momentUnit:'N·mm',Fx:gp.Vl,Fy:-gp.Vc,Fz:gp.P,Mx:-gp.Mc,My:-gp.Ml,Mz:-gp.Mt,rx:0,ry:0,rz:0},['weld']),
  mf('screen','wrc-screen',{designPressure:0,corrosionAllowance:0,pressureStressMethod:'THIN',coordinate:'LINEAR_GAMMA',thrustBasis:'not-applicable',Kn:1,Kb:1},['load'])
],0);
const modelValues=createEvaluator(operations).evaluate(model);
assert.equal(modelValues.diagnostics.size,0);
const screen=wrcScreenPlan(model,modelValues.values)[0];
assert.equal(screen.state,'ready');
const actual=calculateWrc537(screen.input);
assert.equal(actual.ok,true,JSON.stringify(actual.reasons));
actual.rows.forEach((row,i)=>assert.ok(Math.abs(row.stressIntensity-oracle.expected.stressIntensity[i])<1e-9));
const {wrcFeReference}=await import('../src/app/wrc/wrc-calc.js');
const legacyReference=wrcFeReference({...screen.input,designPressure:1});
assert.equal(legacyReference.feMode,'COMPARE');
assert.deepEqual(legacyReference.loadsBase,original.loads);
console.log('Modeller WRC bridge: gamma=5 actual solver, 8 independent oracle points; legacy FE reference only');
