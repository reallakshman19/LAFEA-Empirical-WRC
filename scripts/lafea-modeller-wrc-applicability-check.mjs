import assert from 'node:assert/strict';
import {benchmarkModel,benchmarkInputs} from '../e2e/fixtures/attachment-edit-model.js';
import {bentTrunnion,outsidePad,incompleteCase} from '../e2e/fixtures/wrc-applicability-models.js';
import {createEvaluator,transact} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {engineeringTemplate} from '../src/app/modeller/engineering-template.js';
import {wrcScreenPlan,wrcAttachmentRoute} from '../src/app/modeller/wrc-screen.js';
import {wrcApplicability,checkWrcLimits} from '../src/app/modeller/wrc-applicability.js';

const engine=createEvaluator(operations);
const classify=model=>{
 const {values,diagnostics}=engine.evaluate(model),plans=wrcScreenPlan(model,values);
 return {plans,groups:[...wrcApplicability(model,values,plans,diagnostics).values()]};
};
const blank=classify(benchmarkModel(true));assert.equal(blank.groups[0].route.kind,'cylinder');assert.equal(blank.groups[0].cases.length,0);
const elbow=classify(bentTrunnion());assert.equal(elbow.groups[0].route.kind,'external');assert.match(elbow.groups[0].route.reason,/pipe bend/);assert.equal(elbow.plans.length,0);
const valid=benchmarkModel(false);
const normal=checkWrcLimits(classify(valid).plans[0],valid.revision);assert.equal(normal.state,'within');
assert.ok(normal.warnings.some(w=>w.includes('Reinforcing pad')));
assert.equal(Object.hasOwn(normal,'governing'),false);
const large=outsidePad(),outside=checkWrcLimits(classify(large).plans[0],large.revision);
assert.equal(outside.state,'outside');assert.ok(outside.reasons.some(r=>r.locationId==='PAD_EDGE'&&r.kind==='BETA'));
const incomplete=classify(incompleteCase());assert.equal(incomplete.plans.length,0);assert.match(incomplete.groups[0].cases[0].reason,/finite pressure/);
const make=(family,params)=>engineeringTemplate(family,{...benchmarkInputs,
 padOutsideDiameter:'',padThickness:'',geometryOnly:true,...params});
const sphere=make('nozzle-on-sphere',{});assert.equal(classify(sphere).groups[0].route.kind,'sphere');
const head=make('trunnion-on-ellipsoidal-head',{construction:'solid',hostOD:2000,hostWall:16,outerDepth:572,innerDepth:556,innerRimDiameter:1968});
assert.equal(classify(head).groups[0].route.kind,'crown');
const property=(doc,op,params)=>{
 const before=doc.features.find(f=>f.op===op);return transact(doc,[{type:'put',feature:{...before,params:{...before.params,...params}}}]);
};
assert.match(classify(property(head,'place-on-surface',{station:.75})).groups[0].route.reason,/Only the crown/);
assert.match(classify(property(sphere,'place-on-surface',{inclination:12})).groups[0].route.reason,/inclined/);
const rectangle=make('rectangular-lug-on-pipe',{attachmentLength:220,attachmentWidth:140});
assert.equal(classify(rectangle).groups[0].route.kind,'cylinder');
assert.match(classify(property(rectangle,'place-on-surface',{roll:45})).groups[0].route.reason,/must be aligned/);
assert.equal(wrcAttachmentRoute(undefined,{},{}).kind,'review');
console.log('A3: five model families, route limits, geometry-only, invalid case and pad-edge calculator checks passed.');
