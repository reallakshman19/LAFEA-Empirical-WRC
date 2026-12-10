import assert from 'node:assert/strict';
import {createDocument,transact,restoreDocument} from '../src/app/modeller/document.js';
import {hostFamily,regionOperation,regionPlan,nativeLineage,classifySupport,resolveRegion} from '../src/app/modeller/engineering-regions.js';
import {weldOperation,assessWeld} from '../src/app/modeller/weld-interface.js';
import {encodeRecovery,decodeRecovery} from '../src/app/modeller/recovery.js';
const f=(id,op,params={},inputs=[])=>({id,op,params,inputs});
const request={id:'pressure',target:'cut',root:'host',family:'pipe',role:'inner',tolerance:0.001};
let d=createDocument([f('host','sweep-annulus'),f('cut','subtract',{},['host']),f('pressure','engineering-region',{family:'pipe',role:'inner',tolerance:0.001},['cut','host'])],0);
for(let i=0;i<100;i++){
  d=transact(d,[{type:'put',feature:f('host','sweep-annulus',{radius:100+i})}]);
  const restored=decodeRecovery(encodeRecovery(d));
  assert.equal(restored.revision,i+1);
  assert.deepEqual(restored,d);
  d=restored;
}
assert.equal(decodeRecovery(null),null);
assert.throws(()=>decodeRecovery(JSON.stringify({schema:'wrong',document:d})),/Unsupported/);
assert.throws(()=>decodeRecovery('{'),/JSON|Expected|Unexpected/);
const kinds=['pipe','elbow','sphere'];
let cases=0;
for(const family of kinds)for(let i=0;i<10;i++){
  const outer=100+i*3,inner=outer-10,major=300+i*10;
  const host=family==='sphere'?{kind:'sphere-shell',outer,inner}:{kind:'annular-sweep',section:{outer,inner},path:family==='pipe'?{kind:'line-path',length:500}:{kind:'arc-path',radius:major,angle:90}};
  const surface=family==='pipe'?'CYLINDRE':family==='sphere'?'SPHERE':'TORUS';
  const points=r=>family==='pipe'?[[r,0,100],[0,r,200],[-r,0,300]]:family==='sphere'?[[r,0,0],[0,r,0],[0,0,r]]:[[major+r,0,0],[0,major,r],[major-r,0,0]];
  const faces=[{type:surface,points:points(outer),area:120},{type:surface,points:points(inner),area:40},{type:surface,points:points(inner),area:60}];
  const lineage=nativeLineage('host',host,[]);
  const entry={lineage:nativeLineage('cut',{op:'subtract'},[{lineage}])};
  const q={...request,family};
  assert.equal(hostFamily(host),family);
  assert.equal(regionOperation(q,[{kind:'solid-recipe'},host]).role,'inner');
  assert.deepEqual(resolveRegion(q,entry,faces),{state:'resolved',faceCount:2,area:100});
  assert.deepEqual(resolveRegion(q,entry,[...faces].reverse()),{state:'resolved',faceCount:2,area:100});
  assert.equal(resolveRegion(q,entry,faces.slice(0,1)).state,'unresolved');
  assert.equal(resolveRegion({...q,root:'wrong'},entry,faces).state,'unresolved');
  assert.equal(resolveRegion(q,{lineage:nativeLineage('union',{op:'union'},[{lineage}])},faces).state,'unresolved');
  assert.deepEqual(classifySupport(host,surface,points(outer),0.001),['outer']);
  assert.equal(resolveRegion({...q,tolerance:20},entry,faces).state,'unresolved');
  cases++;
}
assert.equal(cases,30);
assert.equal(regionPlan(d,new Map([['pressure',{kind:'engineering-region',family:'pipe',role:'inner',tolerance:0.001}]]))[0].root,'host');
assert.throws(()=>regionOperation({family:'sphere',role:'start',tolerance:0.1},[{kind:'sphere-shell'},{kind:'sphere-shell'}]),/unavailable/);
assert.equal(restoreDocument(JSON.stringify(d)).revision,100);
console.log('LS02-C 100 recovery round trips and 30 semantic surface scenarios passed');

/** Independent analytical point oracles for rigidly transformed physical support.
 * Forward quarter-turn uses component permutation, not production Rodrigues code.
 * Native, cut and transformed BRep runtime is exercised separately in Chromium.
 */
let transformedCases=0;
for(const family of kinds)for(let i=0;i<10;i++){
  const outer=100+i*3,inner=outer-10,major=300+i*10;
  const host=family==='sphere'?{kind:'sphere-shell',outer,inner}:{kind:'annular-sweep',section:{outer,inner},path:family==='pipe'?{kind:'line-path',length:500}:{kind:'arc-path',radius:major,angle:90}};
  const surface=family==='pipe'?'CYLINDRE':family==='sphere'?'SPHERE':'TORUS';
  const points=r=>family==='pipe'?[[r,0,100],[0,r,200],[-r,0,300]]:family==='sphere'?[[r,0,0],[0,r,0],[0,0,r]]:[[major+r,0,0],[0,major,r],[major-r,0,0]];
  const pivot=[11+i,-17,23],vector=[73,-109+i,157];
  const axisIndex=i%3,sign=i%2?-1:1;
  const axis=[0,0,0];axis[axisIndex]=1;
  const forward=p=>{
    const [x,y,z]=p.map((v,j)=>v-pivot[j]);
    const rotated=axisIndex===0?[x,-sign*z,sign*y]:axisIndex===1?[sign*z,y,-sign*x]:[-sign*y,sign*x,z];
    return rotated.map((v,j)=>v+pivot[j]+vector[j]);
  };
  const native=nativeLineage('host',host,[]);
  const rotated=nativeLineage('rotate',{op:'rotate',params:{axis,pivot,angle:sign*90}},[{lineage:native}]);
  const translated=nativeLineage('move',{op:'translate',params:{vector}},[{lineage:rotated}]);
  const cut=nativeLineage('cut',{op:'subtract'},[{lineage:translated}]);
  const faces=[{type:surface,points:points(outer).map(forward),area:120},{type:surface,points:points(inner).map(forward),area:40},{type:surface,points:points(inner).map(forward),area:60}];
  const q={...request,family};
  assert.deepEqual(resolveRegion(q,{lineage:cut},faces),{state:'resolved',faceCount:2,area:100});
  assert.deepEqual(resolveRegion({...q,role:'outer'},{lineage:cut},faces),{state:'resolved',faceCount:1,area:120});
  assert.equal(resolveRegion({...q,root:'wrong'},{lineage:cut},faces).state,'unresolved');
  assert.equal(resolveRegion({...q,tolerance:20},{lineage:cut},faces).state,'unresolved');
  assert.equal(resolveRegion(q,{lineage:nativeLineage('union',{op:'union'},[{lineage:cut}])},faces).state,'unresolved');
  const movedCut=nativeLineage('move-cut',{op:'translate',params:{vector}},[{lineage:nativeLineage('cut-before-move',{op:'subtract'},[{lineage:rotated}])}]);
  assert.deepEqual(resolveRegion(q,{lineage:movedCut},faces),{state:'resolved',faceCount:2,area:100});
  if(family==='pipe'){
    const caps=[{type:'PLANE',points:[[inner,0,0],[0,outer,0],[-inner,0,0]].map(forward),area:50},{type:'PLANE',points:[[inner,0,500],[0,outer,500],[-inner,0,500]].map(forward),area:60}];
    assert.deepEqual(resolveRegion({...q,role:'start'},{lineage:cut},caps),{state:'resolved',faceCount:1,area:50});
    assert.deepEqual(resolveRegion({...q,role:'end'},{lineage:cut},caps),{state:'resolved',faceCount:1,area:60});
  }
  transformedCases++;
}
assert.equal(transformedCases,30);
console.log('LS02-C rigid transform lineage: 30 analytical surface scenarios, including pipe end regions');

/** Analytic reference surface descriptions exercise classification/ownership only, not OCCT. */
const weldParams={intent:'external',weldType:'fillet',size:4,tolerance:0.001};
let weldCases=0;
for(const family of ['pipe','elbow'])for(const radius of [80,100,120]){
  const host={kind:'annular-sweep',section:{outer:radius,inner:radius-10},path:family==='pipe'?{kind:'line-path',length:500}:{kind:'arc-path',radius:300,angle:90}};
  const trim={kind:'solid-recipe',op:'trim-exterior'};
  const opened={kind:'solid-recipe',op:'subtract'};
  const lineage=nativeLineage('host',host,[]);
  const attachment={value:trim,inputIds:['placed','host']};
  const native={value:host,lineage};
  const cut={value:opened,lineage};
  const ref=weldOperation(weldParams,[trim,host]);
  assert.equal(ref.size,4);
  const request={...ref,id:'weld',target:'trim',host:'host'};
  const surface=family==='pipe'?'CYLINDRE':'TORUS';
  const pts=r=>family==='pipe'?[[r,0,100],[0,r,200],[-r,0,300]]:[[300+r,0,0],[0,300,r],[300-r,0,0]];
  const face={type:surface,points:pts(radius),area:120,outerLength:63};
  const inner={...face,points:pts(radius-10)};
  const got=assessWeld(request,attachment,native,[face,inner]);
  assert.equal(got.state,'footprint');
  assert.equal(got.area,120);
  assert.equal(got.traceLength,63);
  assert.equal(got.structuralConnectivity,'not-verified');
  assert.equal(assessWeld(request,{...attachment,inputIds:['placed','other']},native,[face]).state,'unresolved');
  assert.equal(assessWeld(request,attachment,cut,[face]).state,'unresolved');
  assert.equal(assessWeld(request,attachment,native,[inner]).state,'unresolved');
  assert.equal(assessWeld(request,attachment,native,[face,face]).state,'unresolved');
  assert.equal(assessWeld(request,attachment,native,[{...face,outerLength:0}]).state,'unresolved');
  assert.equal(assessWeld({...request,tolerance:20},attachment,native,[face]).state,'unresolved');
  const nozzle=weldOperation({...weldParams,intent:'penetrating',weldType:'groove'},[trim,opened]);
  assert.equal(assessWeld(nozzle,attachment,cut,[face]).state,'candidate');
  assert.equal(assessWeld(nozzle,attachment,native,[face]).state,'unresolved');
  assert.equal(assessWeld(request,attachment,{...native,lineage:{...lineage,transform:{}}},[face]).state,'unresolved');
  assert.throws(()=>weldOperation({...weldParams,size:0},[trim,host]),/Positive/);
  const model=createDocument([f('host','sweep-annulus'),f('trim','trim-exterior',{},['host']),f('weld','weld-interface',weldParams,['trim','host'])],0);
  const saved=decodeRecovery(encodeRecovery(model));
  assert.deepEqual(saved,model);
  assert.deepEqual(regionPlan(saved,new Map([['weld',ref]])),[request]);
  weldCases++;
}
assert.equal(weldCases,6);
console.log('Weld interface: six analytic host cases, footprint and intent checks passed');
