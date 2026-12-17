import assert from 'node:assert/strict';
import {createDocument,createEvaluator,createHistory,restoreDocument,transact} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {buildAssembly} from '../src/app/modeller/assembly-recipes.js';
import {assemblyLinks} from '../src/app/modeller/assembly-links.js';
import {caseFor,drawingChanges} from '../src/app/modeller/vessel-drawing.js';
import {moveAssembly,spacingRows,mapFromScreens,currentScreenEntries} from '../src/app/modeller/vessel-layout-model.js';
import {rectanglePoints,rectangularDimensions,alignedFootprint} from '../src/app/modeller/rectangular-attachment.js';
import {wrcScreenPlan} from '../src/app/modeller/wrc-screen.js';
import {unrolledLayout} from '../src/app/wrc/vessel-unrolled.js';
import {calculateWrcAttachment,EXAMPLE_CASES} from '../src/app/wrc/wrc-calc.js';
const f=(id,op,params={},inputs=[])=>({id,op,params,inputs}),engine=createEvaluator(operations);
const host=[f('s','annulus',{outerRadius:110,thickness:20}),f('p','line-path',{length:300}),f('h','sweep-annulus',{},['s','p'])];
const history=createHistory(createDocument(host,0),40),example=EXAMPLE_CASES.GAMMA5_ORACLE,gp=example.loads,radius=example.attachmentOutsideDiameter/2;
for(const [prefix,azimuth] of [['A',0],['B',180]]){
  const doc=history.current(),r=buildAssembly({kind:'pipe-trunnion',section:'solid',host:'h',prefix,station:80/300,azimuth,offset:-10,inclination:0,roll:0,radius,length:70,pad:'no'},doc.features,engine.evaluate(doc).values);
  history.apply([...r.features,...r.updates,f(prefix+'w','weld-interface',{intent:'external',weldType:'fillet',size:4,tolerance:.001},[r.attachment,'h']),
    f(prefix+'l','local-load',{frame:'attachment',forceUnit:'N',momentUnit:'N·mm',Fx:gp.Vl,Fy:-gp.Vc,Fz:gp.P,Mx:-gp.Mc,My:-gp.Ml,Mz:-gp.Mt,rx:0,ry:0,rz:0},[prefix+'w']),
    f(prefix+'c','wrc-screen',{designPressure:0,corrosionAllowance:0,pressureStressMethod:'THIN',coordinate:'LINEAR_GAMMA',thrustBasis:'not-applicable',Kn:1,Kb:1},[prefix+'l'])].map(feature=>({type:'put',feature})));
}
const initial=history.current(),ls=doc=>assemblyLinks(doc.features),cases=doc=>ls(doc).map(l=>caseFor(l,'SI'));
const store=doc=>({source:doc,entries:new Map(wrcScreenPlan(doc,engine.evaluate(doc).values).filter(p=>p.state==='ready').map(plan=>[plan.id,{plan,result:calculateWrcAttachment(plan.input)}]))});
const map=(doc,receipt)=>mapFromScreens(doc,ls(doc),cases(doc),receipt,unrolledLayout(cases(doc)));
const receipt=store(initial);assert.equal(receipt.entries.size,2);for(const r of receipt.entries.values())assert.equal(r.result.ok,true,JSON.stringify(r.result.reasons));
const before=map(initial,receipt);assert.ok(before.map?.runs.length>0);assert.deepEqual(before.excluded,[]);assert.deepEqual(before.map.mapped,[0,1]);
const current=receipt.entries.get('Ac').result;
assert.ok(Math.abs(before.map.fields[0].ab-Math.max(...current.locations[0].result.rows.filter(r=>['A','B'].includes(r.location[0])).map(r=>r.stressIntensity)))<1e-12);
assert.equal(map(restoreDocument(JSON.stringify(initial)),receipt).map,null);
assert.equal(currentScreenEntries(receipt,createDocument(initial.features,initial.revision)).size,0);
const moved=transact(initial,moveAssembly(initial,ls(initial)[0],90,375));
assert.equal(ls(moved)[0].placement.params.station,.3);assert.equal(ls(moved)[0].placement.params.azimuth,15);
assert.equal(ls(moved)[1].placement.params.azimuth,180);
assert.equal(map(moved,receipt).map,null);
assert.deepEqual(map(moved,{...receipt,source:moved}).excluded,['A-attachment']);
assert.deepEqual(map(initial,{source:initial,entries:new Map([['Ac',receipt.entries.get('Ac')]])}).excluded,['B-attachment']);
const b=initial.features.find(f=>f.id==='Bc'),different=transact(initial,[{type:'put',feature:{...b,params:{...b.params,designPressure:.2}}}]);
assert.equal(map(different,store(different)).map,null);
for(const [x,angle,ca] of [[80,180,0],[100,0,0],[80,359,0],[160,30,1],[190,90,2],[100,0,3]]){
  const doc=transact(initial,moveAssembly(initial,ls(initial)[1],x,angle)),links=ls(doc),g=spacingRows(cases(doc),links,ca);
  const rm=(220-(20-ca))/2,turn=Math.min(angle%360,360-angle%360)*Math.PI/180;
  const expected=Math.hypot(x-80,turn*rm)-2*radius;
  assert.equal(g.pairs.length,1);assert.ok(Math.abs(g.pairs[0].gap-expected)<1e-9);assert.ok(Math.abs(g.rule.limit-2.5*Math.sqrt(rm*(20-ca)))<1e-9);
  assert.equal(g.pairs[0].close,expected<g.rule.limit);
}
assert.equal(spacingRows(cases(initial),ls(initial),20).rule,null);
const l=ls(initial)[0],tilted=transact(initial,drawingChanges(initial,l,'attachmentInclination',25));assert.deepEqual(spacingRows(cases(tilted),ls(tilted),0).excluded,['A-attachment']);
history.apply(moveAssembly(initial,l,90,375));history.undo();assert.equal(ls(history.current())[0].placement.params.azimuth,0);history.redo();assert.equal(ls(history.current())[0].placement.params.azimuth,15);
const doc=history.current(),recipe=buildAssembly({kind:'rectangular-attachment',host:'h',prefix:'R',station:.5,azimuth:45,offset:-20,inclination:0,roll:90,along:40,around:20,height:70},doc.features,engine.evaluate(doc).values);
history.apply(recipe.features.map(feature=>({type:'put',feature})));
const link=ls(history.current()).find(l=>l.trim.id==='R-attachment');
assert.deepEqual(link.rectangle,{length:40,width:20,height:70});
assert.deepEqual(alignedFootprint(link.rectangle,link.placement.params),{length:20,width:40});
assert.equal(engine.evaluate(history.current()).values.get('R-rectangle').volume,56000);
assert.equal(rectangularDimensions(f('x','polygon-extrude',{points:JSON.stringify([[0,0],[40,0],[40,20],[0,20]]),depth:70})),null);
assert.equal(rectangularDimensions(f('x','polygon-extrude',{points:JSON.stringify([[-20,-10],[20,10],[20,-10],[-20,10]]),depth:70})),null);
assert.deepEqual(rectanglePoints(40,20),[[-20,-10],[20,-10],[20,10],[-20,10]]);
history.apply(drawingChanges(history.current(),link,'attachmentLength',30));
assert.equal(ls(history.current()).find(l=>l.trim.id==='R-attachment').rectangle.width,30);
console.log('PASS actual WRC screens, six current/stale/mixed evidence scenarios, six analytical spacing pairs, atomic position and history, centered rectangular local dimensions');
