import assert from 'node:assert/strict';
import {extendedShell} from '../src/app/modeller/extended-shell.js';
import {classifySupport,regionOperation,nativeLineage,resolveRegion} from '../src/app/modeller/engineering-regions.js';
import {weldOperation} from '../src/app/modeller/weld-interface.js';
import {featurePage,featureIndex,featureConnections} from '../src/app/modeller/feature-navigation.js';
import {geometryTransfers} from '../src/app/modeller/geometry-transfer.js';
const cone=extendedShell('cone-shell',{startRadius:100,endRadius:160,length:400,thickness:8},[]);
const ellipse=extendedShell('ellipsoid-head',{outerRadius:200,outerDepth:100,innerRadius:190,innerDepth:90},[]);
const head=extendedShell('torisphere-head',{rimRadius:200,crownRadius:350,knuckleRadius:40,thickness:8},[]);
const cases=[];
for(let i=1;i<=5;i++){
 const a=i/6*Math.PI/2,z=400*i/6;
 for(const [role,inner] of [['inner',true],['outer',false]]){
  const rc=inner?cone.i0:cone.r0,re=inner?cone.i1:cone.r1,r=rc+(re-rc)*z/400;
  cases.push([cone,'CONE',[r,0,z],role]);
  const R=inner?ellipse.r:ellipse.R,H=inner?ellipse.h:ellipse.H;
  cases.push([ellipse,'REVOLUTION_SURFACE',[R*Math.cos(a),0,H*Math.sin(a)],role]);
  const K=head.K-(inner?8:0),C=head.C-(inner?8:0),b=head.a*i/6,c=head.a+(Math.PI/2-head.a)*i/6;
  cases.push([head,'TORUS',[head.c+K*Math.cos(b),0,K*Math.sin(b)],role],[head,'SPHERE',[C*Math.cos(c),0,C*Math.sin(c)-head.d],role]);
 }
}
for(const [host,type,p,role] of cases){
 assert.deepEqual(classifySupport(host,type,[p],.001),[role]);
 const v=regionOperation({family:host.family,role,tolerance:.001},[host,host]);
 const root=nativeLineage('native',host,[]);
 const moved=nativeLineage('moved',{op:'translate',params:{vector:[21,-42,63]}},[{lineage:root}]);
 const face={type,points:[p.map((x,j)=>x+[21,-42,63][j])],area:7};
 assert.equal(resolveRegion({...v,root:'native'},{lineage:moved},[face]).state,'resolved');
 assert.equal(resolveRegion({...v,root:'wrong'},{lineage:moved},[face]).state,'unresolved');
}
for(const host of [cone,ellipse,head])assert.equal(weldOperation({intent:'external',weldType:'fillet',size:4,tolerance:.001},[{op:'trim-exterior'},host]).kind,'weld-interface');
const features=Array.from({length:10000},(_,i)=>({id:'f'+i,op:'box',inputs:i?['f'+(i-1)]:[],params:{}}));
for(const size of [10,50,200]){const ids=[];for(let p=0;p<Math.ceil(features.length/size);p++)ids.push(...featurePage(features,p,size).items.map(f=>f.id));assert.deepEqual(ids,features.map(f=>f.id));}
const doc={revision:9,features:[{id:'w',inputs:['trim','host']},{id:'trim',inputs:['placed','host']},{id:'placed',inputs:['body','host']},{id:'r',inputs:['host','host']},{id:'unrelated',inputs:['other','other']}]};
const vals=new Map([['r',{kind:'engineering-region',role:'inner'}],['unrelated',{kind:'engineering-region',role:'inner'}]]);
const load={id:'load',weld:'w',state:'mapped',family:'cone',global:{Fx:100},hostLocal:{Fx:100}},connection={id:'w',host:'host',nativeRoot:'host',attachment:'trim'};
const t=geometryTransfers(doc,vals,[load],[connection],[['r',{state:'resolved',area:10}],['unrelated',{state:'resolved',area:999}]])[0];
assert.equal(t.sourceRevision,9);assert.equal(t.sourceIds.attachmentSource,'body');assert.deepEqual(t.regions.map(r=>r.id),['r']);assert.equal(t.pressureApplied,false);
const checks=[
 ['C1 swapped shell surface',classifySupport(cone,'CONE',[[130,0,200]],.001).includes('outer'),classifySupport(cone,'CONE',[[130,0,200]],.001).includes('inner')],
 ['C2 unrelated region',t.regions.some(r=>r.id==='r'),t.regions.some(r=>r.id==='unrelated')],
 ['C3 false crown continuation',classifySupport(head,'SPHERE',[[0,0,head.C-head.d]],.001).includes('outer'),classifySupport(head,'SPHERE',[[head.C,0,-head.d]],.001).includes('outer')],
 ['G1 changed root',resolveRegion({root:'native',family:'cone',role:'outer',tolerance:.001},{lineage:nativeLineage('native',cone,[])},[{type:'CONE',points:[[130,0,200]],area:1}]).state==='resolved',resolveRegion({root:'other',family:'cone',role:'outer',tolerance:.001},{lineage:nativeLineage('native',cone,[])},[{type:'CONE',points:[[130,0,200]],area:1}]).state==='resolved'],
 ['G2 page omission',featurePage(features,1,200).items[0].id==='f200',featurePage(features,2,200).items[0].id==='f200']
];
for(const [id,good,bad] of checks){assert.equal(good,true,id);assert.equal(bad,false,id);console.log(id+' rejected');}
assert.equal(featureConnections(featureIndex(features),'f9998').usedBy[0],'f9999');
console.log('40 curved support witnesses with transformed and wrong-root checks, 3 weld source families, 3 page sizes and 5 falsifiers passed');
