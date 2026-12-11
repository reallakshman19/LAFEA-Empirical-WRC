import assert from 'node:assert/strict';
import {createDocument,createEvaluator,createHistory} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {engineeringTemplate} from '../src/app/modeller/engineering-template.js';
import {parameterChanges} from '../src/app/modeller/parameter-manager.js';
import {supportIntent,pressureIntent,solverIntents} from '../src/app/modeller/solver-intent.js';
import {leaveModellerCase,takeModellerCase} from '../src/app/project/modeller-handoff.js';
import {compareModels} from '../src/app/modeller/model-comparison.js';
import {meshSizeSuggestion} from '../src/app/modeller/mesh-size-advisory.js';
import {PIPE_ROWS,pipeCatalogueRow} from '../src/app/modeller/pipe-catalogue.js';
import {materialDefinition,materialAssignment,resolvedMaterialSettings} from '../src/app/modeller/material-reference.js';
import {resultsCsv} from '../src/app/modeller/results-csv.js';
import {pointDistance,pointAngle} from '../src/app/modeller/measure-points.js';
import {linkedShellMaterial,linkedShellPressure,adoptLinkedPressure,pressureSourceEvidence} from '../src/app/modeller/native-shell-intent-transfer.js';

const base={hostOD:220,hostWall:20,hostLength:300,bendRadius:330,bendAngle:90,attachmentOD:60,attachmentWall:5,projection:75,overlap:25,station:.5,azimuth:0,prefix:'n',construction:'hollow',weldType:'groove',weldSize:5,tolerance:.001,Fx:500,Fy:-400,Fz:3000,Mx:-150000,My:-250000,Mz:-80000,pressure:1,corrosionAllowance:0,pressureMethod:'THIN',coordinate:'LINEAR_GAMMA',thrustBasis:'excluded',Kn:1,Kb:1};
for(const family of ['nozzle-on-pipe','trunnion-on-pipe','trunnion-on-elbow','nozzle-on-sphere']){
  const model=engineeringTemplate(family,base),result=createEvaluator(operations).evaluate(model);
  assert.equal(result.diagnostics.size,0,JSON.stringify([...result.diagnostics]));
  const host=model.features.find(f=>['pipe','elbow','sphere'].includes(f.id));const value=result.values.get(host.id);const R=base.hostOD/2,r=R-base.hostWall;const expected=host.id==='sphere'?4*Math.PI/3*(R**3-r**3):Math.PI*(R**2-r**2)*(host.id==='pipe'?base.hostLength:base.bendRadius*base.bendAngle*Math.PI/180);assert.ok(Math.abs(value.volume-expected)/expected<1e-12);
  if(family==='trunnion-on-elbow')assert.equal(model.features.find(f=>f.op==='place-on-surface').params.azimuth,0);
}
const model=engineeringTemplate('nozzle-on-pipe',base),history=createHistory(model,20);
history.apply(parameterChanges(model,'n-section','outerRadius','40'));
assert.equal(history.current().features.find(f=>f.id==='n-bore-tool').params.radius,35);
assert.throws(()=>parameterChanges(model,'n-section','outerRadius',''));
assert.ok(compareModels(history.current(),model).changed.includes('n-bore-tool'));
history.undo();assert.deepEqual(history.current().features,model.features);
assert.deepEqual(parameterChanges(model,'n-section','outerRadius','30'),[]);
assert.deepEqual(compareModels(history.current(),model),{added:[],removed:[],changed:[]});
const region={kind:'engineering-region',role:'inner'};
const snapshot={regionOwnership:[{id:'r',state:'mapped',root:'pipe'}],geometry:[{id:'pipe',definition:{kind:'annular-sweep',section:{outer:110,inner:90}}}]};assert.deepEqual(meshSizeSuggestion(snapshot,'r',4,3,2),{wallThickness:20,localSize:5,baseSize:15,distance:40});
assert.deepEqual(supportIntent({x:'free',y:'free',z:'free'},[region]).fixed,[]);
assert.throws(()=>pressureIntent({pressure:1,thrustBasis:'excluded'},[{...region,role:'outer'}]));
const f={id:'s',inputs:['r']},v=supportIntent({x:'free',y:'free',z:'free'},[region]);
assert.equal(solverIntents({features:[f]},new Map([['s',v]]),[])[0].restrained,false);
const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
const id1='case-000000000001',id2='case-000000000002';
leaveModellerCase(storage,id1,{schema:'case',case:{name:'first'}});leaveModellerCase(storage,id2,{schema:'case',case:{name:'second'}});
assert.equal(takeModellerCase(storage,'?modellerCase='+id2).case.name,'second');
assert.equal(takeModellerCase(storage,'?modellerCase='+id1).case.name,'first');
assert.throws(()=>takeModellerCase(storage,'?modellerCase='+id1));
for(const n of [25,100,500]){
  const features=Array.from({length:n},(_,i)=>({id:'s'+i,op:'sphere-shell',params:{outerRadius:100+i,thickness:5},inputs:[]}));
  const engine=createEvaluator(operations),h=createHistory(createDocument(features,0),25);
  engine.evaluate(h.current());let elapsed=0;
  for(let i=0;i<20;i++){const f=h.current().features[i%n];h.apply([{type:'put',feature:{...f,params:{...f.params,thickness:6}}}]);const start=performance.now(),result=engine.evaluate(h.current());elapsed+=performance.now()-start;assert.equal(result.computed,1);assert.equal(result.reused,n-1);}
  console.log(n+' analytic nodes: '+(elapsed/20).toFixed(3)+' ms mean evaluation; native BRep not measured');
}
console.log('Production checks passed');

assert.equal(PIPE_ROWS.length,47);for(const [nps,schedule,od,wall] of PIPE_ROWS){const r=pipeCatalogueRow(nps,schedule);assert.equal(r.odMm,od);assert.equal(r.thicknessMm,wall);assert.ok(wall>0&&2*wall<od);}
assert.throws(()=>pipeCatalogueRow(2,'nonexistent'));
const mat=materialDefinition({grade:'User specified',source:'Engineering input',elasticModulus:200000,poissonRatio:.3,density:7850},[]);
const assignment=materialAssignment({thickness:10},[{kind:'sphere-shell'},mat]);assert.equal(assignment.properties.elasticModulus,200000);assert.equal(resolvedMaterialSettings({hostE:210000,hostNu:.29},[{part:'host',properties:mat}]).settings.hostE,200000);assert.equal(resolvedMaterialSettings({hostE:210000},[{part:'host',properties:mat},{part:'host',properties:mat}]).settings.hostE,210000);assert.throws(()=>materialDefinition({...mat,density:0},[]));
assert.throws(()=>resultsCsv(model,{source:history.current(),entries:new Map()}));assert.ok(resultsCsv(model,{source:model,entries:new Map()}).includes('stress intensity (MPa)'));

assert.equal(pointDistance([1,2,3],[4,6,3]),5);assert.throws(()=>pointDistance([1,2,NaN],[4,6,3]));
const cat=pipeCatalogueRow(8,'Sch 40');const catModel=engineeringTemplate('nozzle-on-pipe',{...base,hostOD:cat.odMm,hostWall:cat.thicknessMm,hostCatalogue:cat});const catHistory=createHistory(catModel,20);assert.equal(catModel.features.find(f=>f.id==='pipe-section').params.catalogueSource.schedule,'Sch 40');catHistory.apply(parameterChanges(catModel,'pipe-section','thickness','9'));assert.equal(catHistory.current().features.find(f=>f.id==='pipe-section').params.catalogueSource,undefined);catHistory.undo();assert.equal(catHistory.current().features.find(f=>f.id==='pipe-section').params.catalogueSource.schedule,'Sch 40');

for(const family of ['nozzle-on-pipe','trunnion-on-pipe','trunnion-on-elbow','nozzle-on-sphere']){const m=engineeringTemplate(family,{...base,createRegions:true}),r=createEvaluator(operations).evaluate(m);assert.equal(r.diagnostics.size,0);const regions=m.features.filter(f=>f.op==='engineering-region');assert.equal(regions.length,family.endsWith('sphere')?2:4);for(const f of regions){assert.equal(r.values.get(f.id).kind,'engineering-region');assert.ok(m.features.some(x=>x.id===f.inputs[0]));}}

assert.equal(pointAngle([1,0,0],[0,0,0],[0,1,0]),90);assert.equal(pointAngle([1,0,0],[0,0,0],[-1,0,0]),180);assert.throws(()=>pointAngle([0,0,0],[0,0,0],[1,0,0]));
const snapshot4={revision:3,sourceBinding:'source-A',assignments:[{target:'b',materialId:'m',properties:mat,thicknessMm:10}],regionOwnership:[{id:'r',target:'b',role:'inner',state:'mapped'}],solverIntents:[{id:'p',regionId:'r',kind:'pressure-intent',mapping:'mapped',pressureMPa:2,thrustBasis:'excluded'}]},review4={currentSource:true,currentRevision:3,sourceBinding:'source-A',results:[{id:'b',bound:true,state:'audited'}]},observation4={review:review4,regions:[{id:'r',role:'inner',facetIds:['facet-0']}]};
assert.equal(linkedShellMaterial(snapshot4,'b',review4).elasticModulus,200000);assert.throws(()=>linkedShellMaterial({...snapshot4,assignments:[...snapshot4.assignments,...snapshot4.assignments]},'b',review4));assert.throws(()=>linkedShellMaterial(snapshot4,'b',{...review4,currentSource:false}));
assert.deepEqual(linkedShellPressure(snapshot4,'b','r',observation4),{zone:{regionId:'r',pressure:2,sense:'ALONG_ELEMENT_NORMAL',wallSide:'inner'},intentId:'p',thrustBasis:'excluded'});assert.throws(()=>linkedShellPressure(snapshot4,'b','r',{...observation4,regions:[{id:'r',role:'outer',facetIds:['facet-0']}]}));assert.throws(()=>linkedShellPressure({...snapshot4,solverIntents:[...snapshot4.solverIntents,...snapshot4.solverIntents]},'b','r',observation4));assert.throws(()=>linkedShellPressure(snapshot4,'b','r',{...observation4,review:{...review4,currentRevision:2}}));

const adopted=adoptLinkedPressure({pressureZones:[{regionId:'r',wallSide:'outer',pressure:1}]},linkedShellPressure(snapshot4,'b','r',observation4),3,'source-A');assert.equal(adopted.length,2);assert.equal(adopted[1].modellerSource.thrustBasis,'excluded');assert.equal(pressureSourceEvidence({pressureZones:adopted},3,'source-A').sources[0].state,'copied-current-source');assert.equal(pressureSourceEvidence({pressureZones:adopted},4,'source-A').sources[0].state,'edited-or-stale');assert.equal(pressureSourceEvidence({pressureZones:adopted},3,'source-B').sources[0].state,'edited-or-stale');
const included=adoptLinkedPressure({}, {...linkedShellPressure(snapshot4,'b','r',observation4),thrustBasis:'included'},3,'source-A');assert.ok(pressureSourceEvidence({pressureZones:included,endThrusts:[{loopId:'end'}]},3,'source-A').warnings.some(w=>w.includes('duplicate pressure thrust')));assert.equal(pressureSourceEvidence({pressureZones:included},3,'source-A').warnings.length,0);

assert.throws(()=>linkedShellMaterial({...snapshot4,sourceBinding:'foreign'},'b',review4),/different source/);
assert.throws(()=>linkedShellPressure({...snapshot4,sourceBinding:'foreign'},'b','r',observation4),/different source/);

// Shared physical coordinate contract: no silent projection of drawing padding onto a physical end.
const {shellLocation,physicalPlotLocation}=await import('../src/app/modeller/physical-shell-location.js');
const physicalLayout={ok:true,lengthOk:true,x0:40,y0:24,plotW:400,plotH:180,s:.5,sy:.5};
assert.deepEqual(shellLocation(800,360,800),{x:800,angle:0,station:1});
assert.deepEqual(physicalPlotLocation(physicalLayout,240,114,800),{x:400,angle:180,station:.5});
assert.throws(()=>physicalPlotLocation(physicalLayout,440,114,700),/actual host length/);
assert.throws(()=>shellLocation(-1,0,800),/actual host length/);
assert.throws(()=>physicalPlotLocation({...physicalLayout,lengthOk:false},240,114,800),/unavailable/);
