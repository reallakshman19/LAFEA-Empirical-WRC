import assert from 'node:assert/strict';
import {polygonProfile,revolutionProfile} from '../src/app/modeller/polygon-profile.js';
import {buildAssembly} from '../src/app/modeller/assembly-recipes.js';
import {engineeringAssignment,engineeringSnapshot} from '../src/app/modeller/engineering-ownership.js';
for(let i=1;i<=12;i++){const r=i,R=i+2,L=10+i,p=polygonProfile(JSON.stringify([[r,0],[R,0],[R,L],[r,L]]));for(const angle of [90,360])assert.ok(Math.abs(revolutionProfile(p,angle).volume-Math.PI*(R*R-r*r)*L*angle/360)<1e-8);}
assert.throws(()=>revolutionProfile({points:[[-1,0],[2,0],[2,1]]},90));
assert.throws(()=>revolutionProfile({points:[[1,0],[2,0],[2,1]]},361));
const values=new Map([['pipe',{kind:'annular-sweep',path:{kind:'line-path'}}],['elbow',{kind:'annular-sweep',path:{kind:'arc-path'}}],['sphere',{kind:'sphere-shell'}]]);
const base={"prefix":"a","station":0.5,"azimuth":0,"offset":-25,"inclination":0,"roll":0,"radius":10,"length":70,"thickness":2,"section":"hollow","points":"[[0,0],[20,0],[20,40],[0,40]]","plateThickness":4,"hole":"yes","holeX":10,"holeY":25,"holeRadius":3};
for(const [kind,host] of [['cylinder-nozzle','pipe'],['elbow-trunnion','elbow'],['pipe-trunnion','pipe'],['sphere-nozzle','sphere'],['shell-lug','pipe']]){
  const a=buildAssembly({...base,kind,host},[],values);
  assert.equal(a.intent,kind.endsWith('nozzle')?'penetrating':'external');assert.equal(a.features.some(f=>f.id==='a-opened-host'),kind.endsWith('nozzle'));assert.equal(new Set(a.features.map(f=>f.id)).size,a.features.length);
}
assert.throws(()=>buildAssembly({...base,kind:'elbow-trunnion',host:'elbow',azimuth:180},[],values));
assert.throws(()=>buildAssembly({...base,kind:'sphere-nozzle',host:'pipe'},[],values));
assert.throws(()=>buildAssembly({...base,kind:'pipe-trunnion',host:'pipe'},[{id:'a-section'}],values));
assert.throws(()=>buildAssembly({...base,kind:'pipe-trunnion',host:'pipe',length:null},[],values));
assert.throws(()=>engineeringAssignment({material:'A',thickness:10},[{kind:'local-load'}]));
assert.throws(()=>engineeringAssignment({material:'',thickness:10},[values.get('pipe')]));
const a=engineeringAssignment({material:'SA-106 B',thickness:10},[values.get('pipe')]);
const doc={revision:7,features:[{id:'pipe',op:'sweep-annulus',inputs:[]},{id:'a',op:'engineering-assignment',inputs:['pipe']},{id:'b',op:'engineering-assignment',inputs:['pipe']}]};
const snap=engineeringSnapshot(doc,new Map([['pipe',values.get('pipe')],['a',a],['b',a]]));
assert.equal(snap.revision,7);assert.equal(snap.warnings.length,1);assert.ok(snap.assignments.every(v=>v.target==='pipe'));assert.equal(Object.hasOwn(snap,'results'),false);
console.log('PASS consolidated geometry, assembly and ownership contracts');
