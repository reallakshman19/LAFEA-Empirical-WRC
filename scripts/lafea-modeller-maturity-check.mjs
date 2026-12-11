import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {profileCheck} from '../src/app/modeller/profile-constraints.js';
import {planarFrame} from '../src/app/modeller/planar-face-frame.js';
import {createDocument,createEvaluator,createHistory,restoreDocument} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {kernelPlan} from '../src/app/modeller/solid-operations.js';
import {buildAssembly} from '../src/app/modeller/assembly-recipes.js';
import {engineeringSnapshot} from '../src/app/modeller/engineering-ownership.js';
import {localLoadPlan} from '../src/app/modeller/local-loads.js';
const feature=(id,op,params={},inputs=[])=>({id,op,params,inputs});
const pp={kind:'solid-recipe',op:'polygon-extrude',params:{points:[[0,0],[3,0],[3,4],[0,4]]}};
const pc=profileCheck({checks:'[{"kind":"horizontal","a":0,"b":1},{"kind":"vertical","a":1,"b":2},{"kind":"distance","a":0,"b":2,"value":5},{"kind":"coincident","a":0,"b":1}]',tolerance:.001},[pp]);
assert.deepEqual(pc.results.map(r=>r.satisfied),[true,true,true,false]);
assert.ok(profileCheck({checks:'[{"kind":"radius","value":5}]',tolerance:.001},[{kind:'solid-recipe',op:'sector-extrude',params:{points:[[5,0,0]]}}]).satisfied);
assert.throws(()=>profileCheck({checks:'[{"kind":"horizontal","a":0,"b":8}]',tolerance:.001},[pp]));
assert.equal(planarFrame({origin:[1,2,3],normal:[0,0,-2]}).nz,-1);
assert.throws(()=>planarFrame({origin:[1,2,3],normal:[0,0,0]}));
const root=[feature('section','annulus',{outerRadius:100,thickness:10}),feature('path','line-path',{length:500}),feature('arc','arc-path',{radius:300,angle:90}),feature('pipe','sweep-annulus',{},['section','path']),feature('elbow','sweep-annulus',{},['section','arc']),feature('sphere','sphere-shell',{outerRadius:200,thickness:10})];
const history=createHistory(createDocument(root,0),100),engine=createEvaluator(operations),q=Math.SQRT1_2;
const bases={pipe:[[0,0,1],[0,-1,0],[1,0,0]],sphere:[[0,0,-1],[0,1,0],[1,0,0]],elbow:[[-q,q,0],[0,0,1],[q,q,0]]};
const expected=new Map();
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
for(const [kind,host] of [['cylinder-nozzle','pipe'],['elbow-trunnion','elbow'],['pipe-trunnion','pipe'],['sphere-nozzle','sphere'],['shell-lug','pipe']]){
  const a=buildAssembly({kind,host,prefix:kind,station:.5,azimuth:0,offset:-25,inclination:0,roll:0,radius:10,length:70,thickness:2,section:'hollow',points:'[[-10,0],[10,0],[10,70],[-10,70]]',plateThickness:4,hole:'no'},history.current().features,engine.evaluate(history.current()).values);
  const w=kind+'-weld',changes=a.features.map(feature=>({type:'put',feature}));
  changes.push({type:'put',feature:feature(w,'weld-interface',{intent:a.intent,weldType:'fillet',size:4,tolerance:.001},[a.attachment,a.host])});
  for(let i=0;i<6;i++){
    const keys=['Fx','Fy','Fz','Mx','My','Mz'],p={frame:'attachment',forceUnit:'N',momentUnit:'N·mm',rx:0,ry:0,rz:200};
    for(let j=0;j<6;j++)p[keys[j]]=i===j?(j%2?-1:1)*1000:0;
    const id=kind+'-axis-'+i;changes.push({type:'put',feature:feature(id,'local-load',p,[w])});
    const b=bases[host],F=i<3?b[i].map(x=>x*p[keys[i]]):[0,0,0],M=i>=3?b[i-3].map(x=>x*p[keys[i]]):[0,0,0],r=b[2].map(x=>200*x),C=cross(r,F);
    expected.set(id,[...F,...M.map((x,j)=>x+C[j])]);
  }
  history.apply(changes);
}
let model=history.current(),result=engine.evaluate(model);assert.equal(result.diagnostics.size,0);
const mapped=localLoadPlan(model,result.values);assert.equal(mapped.length,30);
for(const m of mapped){assert.equal(m.state,'mapped');const want=expected.get(m.id);for(const [i,k] of ['Fx','Fy','Fz','Mx','My','Mz'].entries())assert.ok(Math.abs(m.global[k]-want[i])<1e-7,m.id+' '+k);}
const snapshot=engineeringSnapshot(model,result.values);assert.equal(snapshot.loadMappings.length,30);assert.equal(snapshot.revision,model.revision);
console.log('30 real graph load-mapping cases passed');
const signature=JSON.stringify(kernelPlan(model,result.values));
const load=model.features.find(f=>f.op==='local-load');
for(let i=0;i<100;i++){
  history.apply([{type:'put',feature:{...load,params:{...load.params,Fx:i+1}}}]);model=history.current();result=engine.evaluate(model);
  assert.equal(JSON.stringify(kernelPlan(model,result.values)),signature);assert.equal(result.computed,1);
  assert.deepEqual(restoreDocument(JSON.stringify(model)),model);
  history.undo();assert.deepEqual(history.current().features.find(f=>f.id===load.id).params,load.params);history.redo();assert.equal(history.current().features.find(f=>f.id===load.id).params.Fx,i+1);
  history.undo();engine.evaluate(history.current());
}
console.log('100 graph load-only edit/undo/redo/reopen cycles passed');
for(const n of [100,1000,10000]){
  const features=Array.from({length:n},(_,i)=>feature('box-'+i,'solid-box',{x:10+i,y:20,z:30}));
  const model=createDocument(features,0),engine=createEvaluator(operations),start=performance.now(),cold=engine.evaluate(model),coldMs=performance.now()-start;
  const h=createHistory(model,2),samples=[];
  for(let i=0;i<10;i++){h.apply([{type:'put',feature:{...features[0],params:{x:100+i,y:20,z:30}}}]);const t=performance.now(),e=engine.evaluate(h.current());samples.push(performance.now()-t);assert.equal(e.computed,1);assert.equal(e.reused,n-1);}
  samples.sort((a,b)=>a-b);console.log('graph workload '+JSON.stringify({n,coldMs,p50:samples[4],p95:samples[9],reused:n-1,computed:cold.computed,heapBytes:process.memoryUsage().heapUsed}));
}
