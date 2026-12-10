import assert from 'node:assert/strict';
import {buildOffsetTransform,expandOffset,reduceOffset,reduceElement} from '../src/core/local-shell/offset-coupling.js';
import {physicalShellOperation,preparePhysicalShell} from '../src/app/modeller/physical-shell.js';
import {legacyFeOperation} from '../src/app/modeller/legacy-fe.js';
import {localLoadOperation,mapLocalLoad,localLoadPlan} from '../src/app/modeller/local-loads.js';
import {wrcScreenOperation,buildWrcScreen,wrcScreenPlan} from '../src/app/modeller/wrc-screen.js';
import {createDocument,createEvaluator,transact,restoreDocument} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {surfaceFrame,frameRotation,transformPoint,frameHandedness,elbowClockPositions,elbowClockPosition,isElbowSurfaceHost,bendSectionSeamRotation} from '../src/app/modeller/surface-frame.js';
import {solidOperations,visibleBodies} from '../src/app/modeller/solid-operations.js';
const pipe={kind:'annular-sweep',section:{outer:100,inner:90},path:{kind:'line-path',length:500}};
const elbow={kind:'annular-sweep',section:{outer:100,inner:90},path:{kind:'arc-path',radius:300,angle:90}};
const sphere={kind:'sphere-shell',outer:200,inner:190};
const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<t,'Expected '+b+' got '+a);
const dot3=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const vector=(a,b)=>a.forEach((v,i)=>near(v,b[i]));
function rotateVector(v,{axis:k,angle}){
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),d=dot3(k,v);
  const cross=[k[1]*v[2]-k[2]*v[1],k[2]*v[0]-k[0]*v[2],k[0]*v[1]-k[1]*v[0]];
  return v.map((x,i)=>x*c+cross[i]*s+k[i]*d*(1-c));
}
let cases=0;
for(const host of [pipe,elbow,sphere])for(const station of [0.2,0.8])for(const azimuth of [0,90,180,270,37]){
  const p={station,azimuth,offset:-12,inclination:17,roll:31},f=surfaceFrame(host,p);
  const [x,y,z]=f.point,r=Math.hypot(x,y);
  if(host===pipe){near(r,100);near(z,station*500);}
  if(host===elbow){near(Math.hypot(r-300,z),100);near(Math.atan2(y,x),station*Math.PI/2);}
  if(host===sphere){near(Math.hypot(x,y,z),200);near(z,200*Math.cos(station*Math.PI));}
  const radial=azimuth*Math.PI/180;
  if(host===pipe)vector(f.normal,[Math.cos(radial),Math.sin(radial),0]);
  if(host===elbow)vector(f.normal,[Math.cos(radial)*Math.cos(station*Math.PI/2),Math.cos(radial)*Math.sin(station*Math.PI/2),Math.sin(radial)]);
  if(host===sphere)vector(f.normal,[Math.sin(station*Math.PI)*Math.cos(radial),Math.sin(station*Math.PI)*Math.sin(radial),Math.cos(station*Math.PI)]);
  near(dot3(f.origin.map((v,i)=>v-f.point[i]),f.normal),-12);
  near(frameHandedness(f),1);
  near(dot3(f.z,f.normal),Math.cos(17*Math.PI/180));
  near(dot3(f.x,f.transverse),Math.sin(31*Math.PI/180));
  const rotation=frameRotation(f);
  vector(rotateVector([1,0,0],rotation),f.x);
  vector(rotateVector([0,1,0],rotation),f.y);
  vector(rotateVector([0,0,1],rotation),f.z);
  vector(transformPoint(f,[0,0,0]),f.origin);
  cases++;
}
assert.equal(cases,30);
const p={station:0.5,azimuth:0,offset:-10,inclination:0,roll:0};
const body={kind:'solid-recipe',op:'solid-box',params:{},volume:600};
const a=solidOperations['place-on-surface'](p,[body,pipe]);
vector(a.params.origin,[90,0,250]);
const resized={...pipe,section:{outer:120,inner:110}};
vector(solidOperations['place-on-surface'](p,[body,resized]).params.origin,[110,0,250]);
assert.equal(a.volume,600);
assert.throws(()=>surfaceFrame(pipe,{...p,station:2}),/Invalid/);
assert.throws(()=>surfaceFrame(pipe,{...p,inclination:90}),/Invalid/);
assert.throws(()=>surfaceFrame(body,p),/native/);
assert.throws(()=>solidOperations['trim-exterior']({},[body,body]),/native/);
const plan=[['host',pipe,[]],['body',body,[]],['placed',a,['body','host']],['trim',solidOperations['trim-exterior']({},[a,pipe]),['placed','host']]];
assert.deepEqual([...visibleBodies(plan,false)].sort(),['host','trim']);
assert.equal(visibleBodies(plan,true).size,4);
console.log('LS02-B 30 surface frames and placement dependency checks passed');

/** Independent radial distance oracle distinguishes the two bend sides. */
assert.equal(elbowClockPositions.length,4);
assert.equal(elbowClockPositions[0].label,'Extrados (outer bend)');
assert.equal(elbowClockPositions[0].angle,0);
assert.equal(elbowClockPosition(180)?.label,'Intrados (inner bend)');
assert.equal(elbowClockPosition(90)?.label,'Side +Z');
assert.equal(elbowClockPosition(270)?.label,'Side −Z');
assert.equal(elbowClockPosition(37),null);
assert.equal(elbowClockPosition(NaN),null);
assert.equal(isElbowSurfaceHost(elbow),true);
assert.equal(isElbowSurfaceHost(pipe),false);
assert.equal(isElbowSurfaceHost(sphere),false);
let extradosCases=0;
for(const radius of [250,300,350,600])for(const station of [0.2,0.5,0.8]){
  const host={...elbow,path:{...elbow.path,radius}};
  for(const equivalent of [0,360,-360]){
    const named=elbowClockPosition(equivalent);
    assert.equal(named?.label,'Extrados (outer bend)');
    const frame=surfaceFrame(host,{...p,station,azimuth:named.angle});
    near(Math.hypot(frame.point[0],frame.point[1]),radius+100);
    const end=transformPoint(frame,[0,0,70]);
    near(Math.hypot(end[0],end[1]),radius+160);
    near(end[2],0);
    const inside=surfaceFrame(host,{...p,station,azimuth:180});
    near(Math.hypot(inside.point[0],inside.point[1]),radius-100);
    assert.ok(Math.hypot(end[0],end[1])>radius);
    extradosCases++;
  }
}
assert.equal(extradosCases,36);
console.log('Extrados: 36 radial placement reference cases passed');

/** Native circle seam rotation independently checked by vector dot product.
 * Seam moves opposite chosen physical attachment; it does not move section centre/radius.
 */
let seamCases=0;
for(const major of [250,300,600])for(const startAngle of [0,90,180,270,37])for(const attachment of [-360,0,90,180,270,397]){
  const q=startAngle*Math.PI/180;
  const start=[major+100*Math.cos(q),0,100*Math.sin(q)];
  const turn=bendSectionSeamRotation(major,start,attachment);
  assert.ok(turn>=-180&&turn<180,'Expected canonical rotation range');
  const r=(startAngle+turn)*Math.PI/180,a=attachment*Math.PI/180;
  near(Math.cos(r)*Math.cos(a)+Math.sin(r)*Math.sin(a),-1);
  const placed=solidOperations['place-on-surface']({...p,azimuth:attachment},[body,elbow]);
  assert.equal(placed.params.hostAzimuth,attachment);
  seamCases++;
}
assert.equal(seamCases,90);
assert.throws(()=>bendSectionSeamRotation(300,[400,0,NaN],0),/Invalid/);
assert.throws(()=>bendSectionSeamRotation(300,[400,0,0],NaN),/Invalid/);
console.log('Periodic bend section: 90 seam orientation cases passed');

/** Independent signed basis oracle: 4 host placements x six unit components.
 * No invocation of production rotation or moment-shift helpers in the oracle.
 */
const q=Math.SQRT1_2;
const configs=[
  {host:pipe,azimuth:0,station:.5,basis:[[0,0,1],[0,-1,0],[1,0,0]],family:'pipe'},
  {host:pipe,azimuth:90,station:.5,basis:[[0,0,1],[1,0,0],[0,1,0]],family:'pipe'},
  {host:sphere,azimuth:0,station:.5,basis:[[0,0,-1],[0,1,0],[1,0,0]],family:'sphere'},
  {host:elbow,azimuth:0,station:.5,basis:[[-q,q,0],[0,0,1],[q,q,0]],family:'elbow'}
];
const names=['Fx','Fy','Fz','Mx','My','Mz'];
const baseLoad={frame:'attachment',forceUnit:'N',momentUnit:'N·mm',Fx:0,Fy:0,Fz:0,Mx:0,My:0,Mz:0,rx:0,ry:0,rz:200};
const weldInput={kind:'weld-interface'};
let loadCases=0;
for(const c of configs){
  const f=surfaceFrame(c.host,{...p,azimuth:c.azimuth,station:c.station});
  for(let i=0;i<6;i++){
    const v=localLoadOperation({...baseLoad,[names[i]]:1},[weldInput]);
    const result=mapLocalLoad(v,f,c.family,0);
    const force=i<3?c.basis[i]:[0,0,0];
    const moment=i>=3?c.basis[i-3]:i===0?c.basis[1].map(x=>200*x):i===1?c.basis[0].map(x=>-200*x):[0,0,0];
    vector(Object.values(result.global).slice(0,3),force);
    vector(Object.values(result.global).slice(3),moment);
    const localForce=[0,0,0],localMoment=[0,0,0];
    if(i<3){localForce[i]=1;if(i===0)localMoment[1]=200;if(i===1)localMoment[0]=-200;}else localMoment[i-3]=1;
    vector(Object.values(result.hostLocal).slice(0,3),localForce);
    vector(Object.values(result.hostLocal).slice(3),localMoment);
    if(c.family==='pipe'){
      const [fx,fy,fz]=localForce,[mx,my,mz]=localMoment;
      vector(Object.values(result.wrc),[fz,-fy,fx,-mx,-my,-mz]);
    }else assert.equal(result.wrc,null);
    loadCases++;
  }
}
assert.equal(loadCases,24);
const radial=surfaceFrame(pipe,p);
const metric=mapLocalLoad(localLoadOperation({...baseLoad,forceUnit:'kN',momentUnit:'kN·m',Fx:10,My:1},[weldInput]),radial,'pipe',0);
near(metric.hostLocal.Fx,10000);near(metric.hostLocal.My,3000000);
const imperial=mapLocalLoad(localLoadOperation({...baseLoad,forceUnit:'lbf',momentUnit:'in·lbf',Fx:10,My:1},[weldInput]),radial,'pipe',0);
near(imperial.hostLocal.Fx,44.482216152605);near(imperial.hostLocal.My,44.482216152605*200+4.4482216152605*25.4);
const global=mapLocalLoad(localLoadOperation({...baseLoad,frame:'global',Fz:10000},[weldInput]),radial,'pipe',0);
near(global.hostLocal.My,2000000);
near(global.application[0]-global.reference[0],200);
assert.equal(mapLocalLoad(localLoadOperation(baseLoad,[weldInput]),radial,'pipe',15).wrc,null);
assert.throws(()=>localLoadOperation({...baseLoad,Fx:NaN},[weldInput]),/explicit/);
assert.throws(()=>localLoadOperation({...baseLoad,forceUnit:'unknown'},[weldInput]),/units/);
const feature=(id,op,params={},inputs=[])=>({id,op,params,inputs});
const model=createDocument([
  feature('section','annulus',{outerRadius:100,thickness:10}),feature('path','line-path',{length:500}),
  feature('host','sweep-annulus',{},['section','path']),feature('other','sweep-annulus',{},['section','path']),
  feature('tube','solid-cylinder',{radius:10,length:70}),feature('position','place-on-surface',p,['tube','host']),
  feature('trim','trim-exterior',{},['position','host']),feature('weld','weld-interface',{intent:'external',weldType:'fillet',size:4,tolerance:.001},['trim','host']),
  feature('load','local-load',{...baseLoad,Fx:10000},['weld'])
],0);
const evaluator=createEvaluator(operations),initial=evaluator.evaluate(model);
assert.equal(initial.diagnostics.size,0);
const mapped=localLoadPlan(model,initial.values)[0];
assert.equal(mapped.state,'mapped');near(mapped.hostLocal.My,2000000);near(mapped.reference[0],100);
const changed=transact(model,[{type:'put',feature:feature('load','local-load',{...baseLoad,Fx:20000},['weld'])}]);
const changedValues=evaluator.evaluate(changed);
assert.equal(changedValues.computed,1);assert.equal(changedValues.reused,8);
near(localLoadPlan(changed,changedValues.values)[0].hostLocal.My,4000000);
const resizedModel=transact(changed,[{type:'put',feature:feature('section','annulus',{outerRadius:120,thickness:10})}]);
const reopened=restoreDocument(JSON.stringify(resizedModel));
const resizedLoad=localLoadPlan(reopened,evaluator.evaluate(reopened).values)[0];
near(resizedLoad.reference[0],120);near(resizedLoad.hostLocal.My,4000000);
const wrongHost=transact(model,[{type:'put',feature:feature('weld','weld-interface',{intent:'external',weldType:'fillet',size:4,tolerance:.001},['trim','other'])}]);
assert.equal(localLoadPlan(wrongHost,evaluator.evaluate(wrongHost).values)[0].state,'unresolved');
console.log('Local loads: 24 signed unit resultants, eccentricity, SI/US, ownership and edit/reopen checks passed');

const settings=wrcScreenOperation({designPressure:1,corrosionAllowance:2,pressureStressMethod:'LAME',coordinate:'LOG_GAMMA',thrustBasis:'included',Kn:1.2,Kb:1.3},[{kind:'local-load'}]);
const circular={kind:'annular-sweep',path:{kind:'line-path',length:70},section:{outer:10,inner:8}};
const screen=buildWrcScreen(mapped,pipe,p,circular,'external',settings);
assert.equal(screen.state,'ready');
const expectedInputs={shellType:'CYLINDER',shellOutsideDiameter:200,shellThickness:10,corrosionAllowance:2,attachmentType:'TRUNNION',trunnionConstruction:'HOLLOW',attachmentOutsideDiameter:20,attachmentThickness:2,cylinderLength:500,attachmentStation:250,designPressure:1,pressureStressMethod:'LAME',coordinate:'LOG_GAMMA',Kn:1.2,Kb:1.3,forceUnit:'N',momentUnit:'N·mm'};
for(const [key,value] of Object.entries(expectedInputs))assert.equal(screen.input[key],value);
assert.deepEqual(screen.input.loads,mapped.wrc);
const nozzle=buildWrcScreen(mapped,pipe,p,circular,'penetrating',settings);
assert.equal(nozzle.input.attachmentType,'ROUND');
assert.equal(buildWrcScreen(mapped,pipe,p,body,'external',settings).state,'unavailable');
assert.equal(buildWrcScreen(mapped,elbow,p,circular,'external',settings).state,'unavailable');
assert.equal(buildWrcScreen(mapped,sphere,p,circular,'external',settings).state,'unavailable');
assert.equal(buildWrcScreen(mapped,pipe,{...p,inclination:15},circular,'external',settings).state,'unavailable');
assert.equal(buildWrcScreen(mapped,pipe,p,circular,'penetrating',{...settings,thrustBasis:'not-applicable'}).state,'unavailable');
assert.equal(buildWrcScreen(mapped,pipe,p,circular,'external',{...settings,corrosionAllowance:10}).state,'unavailable');
const excluded=buildWrcScreen(mapped,pipe,p,circular,'penetrating',{...settings,thrustBasis:'excluded'});
assert.deepEqual(excluded.input.loads,mapped.wrc);assert.ok(excluded.warning.includes('exclude pressure thrust'));
const screenModel=transact(model,[{type:'put',feature:feature('screen','wrc-screen',settings,['load'])}]);
const evaluated=evaluator.evaluate(screenModel);
assert.equal(evaluated.diagnostics.size,0);
const planned=wrcScreenPlan(screenModel,evaluated.values)[0];
assert.equal(planned.state,'ready');assert.equal(planned.input.trunnionConstruction,'SOLID');
assert.equal(planned.input.attachmentThickness,10);
const reopenedScreen=restoreDocument(JSON.stringify(screenModel));
assert.deepEqual(wrcScreenPlan(reopenedScreen,evaluator.evaluate(reopenedScreen).values),[planned]);
console.log('WRC adapter: explicit geometry, loads, pressure, scope and graph mapping checks passed');

const feOptions={patchFactor:2.5,patchDivisions:16,rings:10,ringGrading:1.7,plugRings:3,loadRing:1,plugFactor:4,outerGrowth:1.35,maxOuterElement:400,elasticModulus:200000,poissonRatio:.3,preconditioner:'IC0'};
for(const divisions of [8,12,16]){
  const setting=legacyFeOperation({...feOptions,patchDivisions:divisions},[{kind:'wrc-screen'}]);
  assert.equal(setting.options.patchDivisions,divisions);
  assert.equal(setting.options.elasticModulus,200000);
  assert.equal(setting.options.plugFactor,4);
}
assert.throws(()=>legacyFeOperation({...feOptions,patchFactor:1},[{kind:'wrc-screen'}]),/Invalid/);
assert.throws(()=>legacyFeOperation({...feOptions,patchDivisions:7},[{kind:'wrc-screen'}]),/Invalid/);
assert.throws(()=>legacyFeOperation({...feOptions,loadRing:4},[{kind:'wrc-screen'}]),/Invalid/);
assert.throws(()=>legacyFeOperation({...feOptions,poissonRatio:.5},[{kind:'wrc-screen'}]),/Invalid/);
assert.throws(()=>legacyFeOperation({...feOptions,elasticModulus:0},[{kind:'wrc-screen'}]),/Invalid/);
assert.throws(()=>legacyFeOperation({...feOptions,outerGrowth:1},[{kind:'wrc-screen'}]),/Invalid/);
assert.throws(()=>legacyFeOperation({...feOptions,preconditioner:'invalid'},[{kind:'wrc-screen'}]),/settings/);
const feModel=transact(screenModel,[{type:'put',feature:feature('fe','legacy-fe',feOptions,['screen'])}]);
const feEval=evaluator.evaluate(feModel);
assert.equal(feEval.diagnostics.size,0);
assert.deepEqual(feEval.values.get('fe').options,feOptions);
assert.deepEqual(evaluator.evaluate(restoreDocument(JSON.stringify(feModel))).values.get('fe').options,feOptions);
console.log('Legacy FE settings: three refinement levels, explicit material, validation and recovery passed');

/** Independent analytic residuals and wrench sums, no solver execution. */
const shellSettings={patchRadius:30,sectors:16,hostRings:3,tubeRings:3,hostE:200000,hostNu:.3,tubeE:190000,tubeNu:.29,pressure:1,boundary:'fixed',thrustBasis:'included'};
const tubeSource={kind:'annular-sweep',section:{outer:10,inner:8},path:{kind:'line-path',length:70}};
let shellCases=0;
for(const [host,intent] of [[pipe,'penetrating'],[elbow,'external']])for(const sectors of [12,24,48]){
  const s=physicalShellOperation({...shellSettings,sectors},[{kind:'local-load'}]);
  const position={...p,azimuth:0,offset:-25,inclination:0,roll:0};
  const basis=surfaceFrame(host,position);
  for(let k=0;k<6;k++){
    const values=[0,0,0,0,0,0];values[k]=k<3?10000:2000000;
    const global=Object.fromEntries(['Fx','Fy','Fz','Mx','My','Mz'].map((name,i)=>[name,values[i]]));
    const actual=preparePhysicalShell(host,position,tubeSource,intent,{state:'mapped',reference:basis.point,global},s);
    assert.equal(actual.interfacePairs.length,sectors);
    assert.equal(actual.structuralConnectivity,'not-coupled');
    assert.equal(actual.nodes.some(n=>n.nodeId==='HC'),intent==='external');
    assert.equal(actual.pressure.applied,false);
    assert.equal(actual.pressure.wettedElementCandidates.length,actual.elements.filter(e=>e.materialId==='host'||intent==='penetrating').length);
    const nodes=new Map(actual.nodes.map(n=>[n.nodeId,n]));
    assert.equal(nodes.size,actual.nodes.length);
    assert.equal(actual.cutNodes.length,sectors);
    assert.equal(actual.materials[1].elasticModulus,190000);
    for(const node of actual.nodes){
      const [x,y,z]=node.position;
      const radius=host===pipe?Math.hypot(x,y):Math.hypot(Math.hypot(x,y)-host.path.radius,z);
      if(node.sourceReference==='host')near(radius,95);
      else if(node.nodeId.startsWith('T0:'))near(radius,100);
      near(Math.hypot(...node.director),1);
    }
    for(const pair of actual.interfacePairs){
      const h=nodes.get(pair.hostNode),t=nodes.get(pair.attachmentNode);
      vector(pair.offset,t.position.map((v,i)=>v-h.position[i]));
      assert.ok(Math.hypot(...pair.offset)>4.9);
    }
    const F=[0,0,0],M=[0,0,0];
    for(const entry of actual.freeEndForces){
      const [x,y,z]=nodes.get(entry.nodeId).position.map((v,i)=>v-basis.point[i]),[fx,fy,fz]=entry.force;
      F[0]+=fx;F[1]+=fy;F[2]+=fz;M[0]+=y*fz-z*fy;M[1]+=z*fx-x*fz;M[2]+=x*fy-y*fx;
    }
    for(let i=0;i<3;i++){assert.ok(Math.abs(F[i]-values[i])<1e-6);assert.ok(Math.abs(M[i]-values[i+3])<1e-5);}
    shellCases++;
  }
}
assert.equal(shellCases,36);
assert.throws(()=>physicalShellOperation({...shellSettings,tubeE:0},[{kind:'local-load'}]),/Invalid/);
console.log('Physical shell preparation: 36 actual analytic mesh/wrench cases; separate interface pairs; no structural solve');

/** Independent rigid-motion and work-conjugacy checks on actual native shell meshes. */
let coupledCases=0;
for(const [host,intent] of [[pipe,'penetrating'],[elbow,'external']])for(const sectors of [12,24,48])for(const patchRadius of [20,30,40]){
  const position={...p,azimuth:0,offset:-25,inclination:0,roll:0};
  const basis=surfaceFrame(host,position);
  const settings=physicalShellOperation({...shellSettings,sectors,patchRadius},[{kind:'local-load'}]);
  const mesh=preparePhysicalShell(host,position,tubeSource,intent,{state:'mapped',reference:basis.point,global:{Fx:10000,Fy:0,Fz:0,Mx:0,My:0,Mz:0}},settings);
  const T=buildOffsetTransform(mesh.nodes,mesh.interfacePairs,[],1e-8);
  assert.equal(T.size,5*mesh.nodes.length-4*sectors);
  const nodes=new Map(mesh.nodes.map((n,i)=>[n.nodeId,{n,i}]));
  for(let k=0;k<6;k++){
    const tr=[0,0,0],omega=[0,0,0];
    if(k<3)tr[k]=1;else omega[k-3]=.01;
    const motion=n=>{const [x,y,z]=n.position,[a,b,c]=omega;return [tr[0]+b*z-c*y,tr[1]+c*x-a*z,tr[2]+a*y-b*x,dot3(omega,n.rotationBasis1),dot3(omega,n.rotationBasis2)];};
    const q=Array(T.size).fill(0),paired=new Set();
    mesh.interfacePairs.forEach((pair,i)=>{
      const h=nodes.get(pair.hostNode).n; q.splice(6*i,6,...motion(h).slice(0,3),...omega);
      paired.add(pair.hostNode);paired.add(pair.attachmentNode);
    });
    let j=6*sectors;
    for(const n of mesh.nodes)if(!paired.has(n.nodeId)){q.splice(j,5,...motion(n));j+=5;}
    const full=expandOffset(T,q);
    mesh.nodes.forEach((n,i)=>motion(n).forEach((v,k)=>near(full[5*i+k],v,1e-8)));
    const f=full.map((_,i)=>Math.sin(i+1));
    near(dot3(full,f),dot3(q,reduceOffset(T,f)),1e-7);
  }
  const fixed=buildOffsetTransform(mesh.nodes,mesh.interfacePairs,mesh.cutNodes,1e-8);
  assert.equal(fixed.size,T.size-5*mesh.cutNodes.length);
  for(const id of mesh.cutNodes)assert.ok(fixed.rows.slice(nodes.get(id).i*5,nodes.get(id).i*5+5).every(row=>row.length===0));
  const first=mesh.interfacePairs[0];
  assert.throws(()=>buildOffsetTransform(mesh.nodes,[...mesh.interfacePairs,first],[],1e-8),/repeated/);
  assert.throws(()=>buildOffsetTransform(mesh.nodes,[{...first,offset:[0,0,0]}],[],1e-8),/offset/);
  const indices=[...Array(10)].map((_,i)=>i),K=indices.map(i=>indices.map(j=>i===j?2:0));
  const contribution=reduceElement(T,indices,K);
  const trial=Array.from({length:T.size},(_,i)=>Math.cos(i)),u=expandOffset(T,trial).slice(0,10),v=contribution.indices.map(i=>trial[i]);
  near(2*dot3(u,u),v.reduce((s,x,i)=>s+x*dot3(contribution.localMatrix[i],v),0),1e-8);
  coupledCases++;
}
assert.equal(coupledCases,18);
console.log('Offset coupling: 18 mesh/domain cases, 108 rigid modes, work conjugacy and element energy');
