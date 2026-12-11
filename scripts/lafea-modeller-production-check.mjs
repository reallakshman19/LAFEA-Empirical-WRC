import assert from 'node:assert/strict';
import {createDocument,createEvaluator,createHistory} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {engineeringTemplate} from '../src/app/modeller/engineering-template.js';
import {parameterChanges} from '../src/app/modeller/parameter-manager.js';
import {supportIntent,pressureIntent,solverIntents} from '../src/app/modeller/solver-intent.js';
import {leaveModellerCase,takeModellerCase} from '../src/app/project/modeller-handoff.js';
import {compareModels} from '../src/app/modeller/model-comparison.js';
import {meshSizeSuggestion} from '../src/app/modeller/mesh-size-advisory.js';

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
