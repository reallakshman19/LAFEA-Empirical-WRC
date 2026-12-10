import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {curvedProfile} from '../src/app/modeller/curved-profile.js';
import {buildAssembly} from '../src/app/modeller/assembly-recipes.js';
import {createDocument,createEvaluator,createHistory,restoreDocument} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {interfaceEvidence,currentRegionEvidence} from '../src/app/modeller/interface-evidence.js';
import {featureIndex,featureConnections,filterFeatures} from '../src/app/modeller/feature-navigation.js';
const f=(id,op,params={},inputs=[])=>({id,op,params,inputs});
const wire=r=>[{a:[-r,0],b:[0,0]},{a:[0,0],b:[r,0]},{a:[r,0],m:[0,r],b:[-r,0]}];
for(let i=1;i<=30;i++){
  const r=3+i,d=2+i/3,raw=wire(r);
  const p=curvedProfile(JSON.stringify(i%2?raw:raw.slice().reverse().map(s=>({...s,a:s.b,b:s.a}))),d);
  assert.ok(Math.abs(p.volume-Math.PI*r*r*d/2)<1e-9*Math.max(1,p.volume));
}
const roots=[f('ann','annulus',{outerRadius:100,thickness:10}),f('line','line-path',{length:500}),f('arc','arc-path',{radius:300,angle:90}),f('pipe','sweep-annulus',{},['ann','line']),f('elbow','sweep-annulus',{},['ann','arc']),f('sphere','sphere-shell',{outerRadius:200,thickness:10}),f('cone','cone-shell',{startRadius:100,endRadius:160,length:400,thickness:8}),f('ellipse','ellipsoid-head',{outerRadius:200,outerDepth:100,innerRadius:190,innerDepth:90}),f('dished','torisphere-head',{rimRadius:200,crownRadius:350,knuckleRadius:40,thickness:8}),f('custom','curved-profile-extrude',{segments:JSON.stringify(wire(15)),depth:70})];
let h=createHistory(createDocument(roots,0),100),engine=createEvaluator(operations);
for(const host of ['pipe','elbow','sphere','cone','ellipse','dished']){
  const before=engine.evaluate(h.current()),recipe=buildAssembly({kind:'custom-external',source:'custom',host,prefix:host,station:.5,azimuth:0,offset:-20,inclination:0,roll:0},h.current().features,before.values);
  assert.equal(recipe.host,host);assert.equal(recipe.intent,'external');assert.equal(recipe.features.length,2);
  h.apply(recipe.features.map(feature=>({type:'put',feature})));
  assert.equal(engine.evaluate(h.current()).diagnostics.size,0);
}
const feature=f('w','weld-interface',{intent:'penetrating'},['attach','opened']);
const features=[f('root','sweep-annulus'),f('other','sweep-annulus'),f('source','solid-cylinder'),f('placed','place-on-surface',{},['source','root']),f('attach','trim-exterior',{},['placed','root']),f('opened','subtract',{},['root','placed']),feature,f('bore','bore-inspection',{},['opened','attach']),f('wrong','bore-inspection',{},['other','attach'])];
const values=new Map([['w',{kind:'weld-interface',intent:'penetrating'}],['bore',{kind:'bore-inspection'}],['wrong',{kind:'bore-inspection'}]]);
for(let i=0;i<20;i++){
  const state=i%2?'warning':'measured',native=[['w',{state:'candidate',area:20,traceLength:18}],['bore',{state}],['wrong',{state:'measured'}]];
  const result=interfaceEvidence({features,revision:i},values,native)[0];
  assert.equal(result.hostWall,state==='measured'?'bore-measured':'unresolved');assert.equal(result.bore.length,1);assert.equal(result.bore[0].id,'bore');assert.equal(result.sourceRevision,i);assert.equal(result.structuralConnectivity,'not-verified');
}
const nav=featureIndex(h.current().features);assert.equal(featureConnections(nav,'custom').usedBy.length,6);assert.equal(filterFeatures(h.current().features,'elbow place',{}).length,1);
for(let i=0;i<100;i++){
  h.apply([{type:'put',feature:{...roots.at(-1),params:{segments:JSON.stringify(wire(15+i/100)),depth:70}}}]);
  const m=h.current();assert.deepEqual(restoreDocument(JSON.stringify(m)),m);assert.equal(engine.evaluate(m).diagnostics.size,0);h.undo();h.redo();assert.equal(engine.evaluate(h.current()).diagnostics.size,0);
}
for(const n of [100,1000,10000]){
  const list=Array.from({length:n},(_,i)=>f('item-'+i,'solid-box',{x:i+1,y:1,z:1},i?['item-'+(i-1)]:[]));
  const times=[];for(let i=0;i<20;i++){const start=performance.now(),index=featureIndex(list);assert.equal(featureConnections(index,'item-0').usedBy[0],'item-1');assert.equal(filterFeatures(list,'solid-box',{}).length,n);times.push(performance.now()-start);}
  times.sort((a,b)=>a-b);console.log('feature navigation '+JSON.stringify({n,p50:times[9],p95:times[18]}));
}
const checks=[
 ['C1 wrong arc direction',()=>Math.abs(curvedProfile(JSON.stringify(wire(5)),2).volume-Math.PI*25)<1e-9,()=>Math.abs(curvedProfile(JSON.stringify(wire(5).map((s,i)=>i===2?{...s,m:[0,-5]}:s)),2).volume-Math.PI*25)<1e-9],
 ['C2 unrelated bore',()=>interfaceEvidence({features,revision:1},values,[['bore',{state:'measured'}]])[0].hostWall==='bore-measured',()=>interfaceEvidence({features,revision:1},values,[['wrong',{state:'measured'}]])[0].hostWall==='bore-measured'],
 ['C3 invalid host source',()=>interfaceEvidence({features,revision:1},values,[['bore',{state:'measured'}]])[0].hostWall==='bore-measured',()=>interfaceEvidence({features:features.map(x=>x.id==='opened'?{...x,inputs:['other','placed']}:x),revision:1},values,[['bore',{state:'measured'}]])[0].hostWall==='bore-measured'],
 ['G1 stale observation',()=>currentRegionEvidence({signature:'a',regions:[['bore',{state:'measured'}]]},'a').length===1,()=>currentRegionEvidence({signature:'a',regions:[['bore',{state:'measured'}]]},'b').length===1],
 ['G2 graph dependency',()=>featureConnections(nav,'custom').usedBy.length===6,()=>featureConnections(featureIndex(h.current().features.filter(x=>x.id!=='elbow-placed')),'custom').usedBy.length===6]
];
// A changed arc can have the same unsigned area, so discriminate signed geometric position, not volume alone.
const original=curvedProfile(JSON.stringify(wire(5)),2),flipped=curvedProfile(JSON.stringify(wire(5).map((s,i)=>i===2?{...s,m:[0,-5]}:s)),2);
checks[0][1]=()=>original.segments.some(s=>s.m?.[1]===5);
checks[0][2]=()=>flipped.segments.some(s=>s.m?.[1]===5);
for(const [id,good,bad] of checks){assert.equal(good(),true,id);assert.equal(bad(),false,id);console.log(id+' rejected');}
assert.throws(()=>curvedProfile(JSON.stringify([{a:[0,0],b:[1,0]},{a:[1,0],b:[1,1]},{a:[1,1],b:[0,0],m:[.5,.5]}]),1),/collinear/);
console.log('30 independent profile references, 6 host families, 20 connection ownership cases, 100 lifecycle cycles and 5 falsifiers passed');
