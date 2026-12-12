import assert from 'node:assert/strict';
import {nativeLoopPairs,reconcileLoopIds} from '../src/app/modeller/native-shell-joints.js';
import {explicitPressureZones,endThrust} from '../src/app/modeller/native-shell-pressure.js';
import {loadAssemblyWorkspace,remeshAssemblyBody} from '../src/app/modeller/native-shell-workspace.js';
import {shellPressureRegionFacets} from '../src/app/modeller/mesh-spatial-correspondence.js';
import {inspectShellAssembly,buildNativeShellAssembly} from '../src/app/modeller/native-shell-assembly.js';
import {solveOffsetShellCases} from '../src/app/modeller/physical-shell-solve.js';
import {copiedMaterial} from '../src/app/modeller/material-source.js';
import {linkedShellPressure,adoptLinkedPressure,linkedShellSupport,linkedShellMaterial} from '../src/app/modeller/native-shell-intent-transfer.js';
import {copiedSupport} from '../src/app/modeller/support-source.js';
const close=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' vs '+b);
const same=(a,b,t)=>a.forEach((x,i)=>close(x,b[i],t));
const pts=[[0,0,0],[5,0,0],[5,5,0],[0,5,0]],mk=(bodyId,positions,dir)=>({bodyId,nodes:positions.map((position,i)=>({id:i+1,position,director:dir}))});
const a=mk('a',pts,[0,0,1]),b=mk('b',[...pts.slice(2),...pts.slice(0,2)].map(p=>[p[0],p[1],.5]),[1,0,0]);
const settings={maxOffsetMm:1,directorSinTolerance:.01};
const pairs=nativeLoopPairs(a,b,settings);assert.equal(pairs.length,4);same(pairs[0].offset,[0,0,.5]);assert.equal(pairs[0].attachmentNode,JSON.stringify(['b','3']));
assert.throws(()=>nativeLoopPairs(a,b,{...settings,maxOffsetMm:.1}),/distant/);
assert.throws(()=>nativeLoopPairs(a,mk('b',pts,[0,0,1]),settings),/Parallel/);
assert.throws(()=>nativeLoopPairs(a,mk('b',pts.slice(0,3),[1,0,0]),settings),/equally/);
assert.throws(()=>nativeLoopPairs(a,mk('b',[pts[0],pts[2],pts[1],pts[3]],[1,0,0]),settings),/cyclic/);
assert.throws(()=>nativeLoopPairs(a,mk('b',[pts[0],pts[0],pts[2],pts[3]],[1,0,0]),settings),/Ambiguous/);
const els=[{elementId:'facet-0'},{elementId:'facet-1'},{elementId:'facet-2'}],regions=new Map([['inner',['facet-0','facet-2']],['wrong',['facet-1','foreign']]]);
const zone={regionId:'inner',pressure:2,sense:'ALONG_ELEMENT_NORMAL'};
assert.deepEqual(explicitPressureZones(els,[zone],regions).map(p=>p.elementId),['facet-0','facet-2']);
assert.throws(()=>explicitPressureZones(els,[zone,zone],regions),/Overlapping/);
assert.throws(()=>explicitPressureZones(els,[{...zone,regionId:'wrong'}],regions),/foreign/);
assert.throws(()=>explicitPressureZones(els,[{...zone,pressure:-1}],regions),/magnitude/);
const thrust={pressure:2,areaMm2:25,direction:[0,0,3],reference:[2,2,0],thrustBasis:'excluded'};
const w=endThrust(a.nodes,thrust);same(w.appliedForce,[0,0,50]);same(w.appliedMoment,[0,0,0]);
assert.throws(()=>endThrust(a.nodes,{...thrust,thrustBasis:'included'}),/excluded/);
assert.throws(()=>endThrust(a.nodes,{...thrust,direction:[0,0,0]}),/nonzero/);
const flat={bodyId:'plate',nodes:[[1,0,0,0],[2,1,0,0],[3,1,1,0],[4,0,1,0]],triangles:[[1,2,3],[1,3,4]],nodeProperties:[1,2,3,4].map(nodeId=>({nodeId,director:[0,0,1],innerOffsetMm:-1,outerOffsetMm:1}))};
const cad={surface:{vertices:[0,0,-1,1,0,-1,1,1,-1],triangles:[0,1,2]}};
assert.deepEqual(shellPressureRegionFacets(flat,cad,[{id:'inner',target:'plate',state:'mapped',role:'inner',displayFaces:[{triangleStart:0,triangleCount:1}]}],.001)[0].facetIds,['facet-0']);
const oldLoops=[{id:'old',points:pts}],newLoops=[{id:'new',points:[pts[2],pts[1],pts[0],pts[3]]}];
assert.equal(reconcileLoopIds(oldLoops,newLoops,.001)[0].newId,'new');
assert.equal(reconcileLoopIds(oldLoops,[...newLoops,{...newLoops[0],id:'duplicate'}],.001)[0].newId,null);
assert.equal(reconcileLoopIds(oldLoops,[{id:'far',points:pts.map(p=>[p[0]+10,p[1],p[2]])}],.001)[0].newId,null);
const oldBundle={schema:'local-stress-shell-mesh-handoff/1',bodyId:'a',sourceBinding:'source',sourceRevision:1},replacement={...oldBundle,meshSizeMm:2};
const workspace={schema:'native-shell-assembly-workspace/1',bodies:[{bundle:oldBundle,intent:{boundaries:[{loopId:'old',role:'free-end',condition:'wrench'}]}}],joints:[{aBody:'a',aLoop:'old',bBody:'b',bLoop:'untouched'}],cases:[{id:'LC',bodies:[{bodyId:'a',wrenches:[{loopId:'old'}],endThrusts:[{loopId:'old'}],pressureZones:[zone]}]}]};
const observation=loops=>({review:{results:[{bound:true}]},loops});
assert.deepEqual(loadAssemblyWorkspace(JSON.parse(JSON.stringify(workspace))),workspace);
const proposed=remeshAssemblyBody(workspace,replacement,observation(oldLoops),observation(newLoops),.001);
assert.equal(proposed.state,'proposed');assert.equal(proposed.workspace.joints[0].aLoop,'new');assert.equal(proposed.workspace.joints[0].bLoop,'untouched');assert.equal(proposed.workspace.cases[0].bodies[0].endThrusts[0].loopId,'new');assert.deepEqual(proposed.workspace.cases[0].bodies[0].pressureZones,[zone]);assert.equal(workspace.joints[0].aLoop,'old');
assert.throws(()=>remeshAssemblyBody(workspace,{...replacement,sourceBinding:'foreign'},observation(oldLoops),observation(newLoops),.001),/same source/);
assert.equal(remeshAssemblyBody(workspace,replacement,observation(oldLoops),observation([...newLoops,{...newLoops[0],id:'duplicate'}]),.001).state,'unresolved');
// Actual existing canonical/offset FE solver on an idealized annular plate and cylindrical shell.
const n=12,areaPolygon=r=>n*r*r*Math.sin(2*Math.PI/n)/2;
function ringBody(id,rings,tube){
 const nodes=[],nodeProperties=[],triangles=[];
 for(const [r,z] of rings)for(let i=0;i<n;i++){const t=2*Math.PI*i/n,nodeId=nodes.length+1;nodes.push([nodeId,r*Math.cos(t),r*Math.sin(t),z]);nodeProperties.push({nodeId,director:tube?[Math.cos(t),Math.sin(t),0]:[0,0,1],outerOffsetMm:.5,innerOffsetMm:-.5,thicknessMm:1});}
 for(let i=0;i<n;i++){const a=i+1,b=(i+1)%n+1,c=b+n,d=a+n;triangles.push(...(tube?[[a,b,c],[a,c,d]]:[[a,d,c],[a,c,b]]));}
 const area=tube?2*n*10*Math.sin(Math.PI/n)*19.5:areaPolygon(20)-areaPolygon(10);
 return {schema:'local-stress-shell-mesh-handoff/1',bodyId:id,sourceRevision:1,sourceBinding:'assembly-source',units:{length:'mm'},nodes,nodeProperties,triangles,referenceAreaMm2:area,referenceVolumeMm3:area};
}
const host=ringBody('host',[[10,0],[20,0]],false),tube=ringBody('tube',[[10,.5],[10,20]],true);
const current={revision:1,sourceBinding:'assembly-source',bodies:[host,tube].map(b=>({id:b.bodyId,volumeMm3:b.referenceVolumeMm3})),regions:[]};
const tol={areaRelativeTolerance:1e-6,referenceRelativeTolerance:1e-6};
const intent={materialLabel:'Explicit steel',elasticModulus:200000,poissonRatio:.3,pressureSense:'none',boundaries:[]};
const ws={schema:'native-shell-assembly-workspace/1',bodies:[host,tube].map(bundle=>({bundle,intent:{...intent,boundaries:[]}})),joints:[],cases:[]};
const obs=inspectShellAssembly(ws,current,tol);
assert.ok(obs.every(b=>b.review.results[0].bound),JSON.stringify(obs.map(x=>x.review.warnings)));
const hi=obs[0].loops.find(l=>l.nodeIds.every(id=>id<=n)).id,ho=obs[0].loops.find(l=>l.nodeIds.every(id=>id>n)).id;
const tl=obs[1].loops.find(l=>l.nodeIds.every(id=>id<=n)).id,tu=obs[1].loops.find(l=>l.nodeIds.every(id=>id>n)).id;
ws.bodies[0].intent.boundaries=[{loopId:hi,role:'weld',condition:'free'},{loopId:ho,role:'remote-cut',condition:'fixed'}];
const reference=[0,0,20];
ws.bodies[1].intent.boundaries=[{loopId:tl,role:'weld',condition:'free'},{loopId:tu,role:'free-end',condition:'wrench',reference,force:[0,0,100],moment:[0,0,0]}];
ws.joints=[{aBody:'host',aLoop:hi,bBody:'tube',bLoop:tl,maxOffsetMm:1,directorSinTolerance:.01}];
ws.cases=[{id:'LC1',bodies:[{bodyId:'host',pressureZones:[{regionId:'whole-body',pressure:.2,sense:'ALONG_ELEMENT_NORMAL'}]},{bodyId:'tube',endThrusts:[{loopId:tu,pressure:.1,areaMm2:100,direction:[0,0,1],reference,thrustBasis:'excluded'}]}]},{id:'LC2',bodies:[{bodyId:'tube',wrenches:[{loopId:tu,reference,force:[0,0,-100],moment:[0,0,0]}]}]}];
const prepared=buildNativeShellAssembly(ws,current,tol,obs);
assert.equal(prepared.pairs.length,n);assert.equal(prepared.model.loadCases.length,2);assert.equal(prepared.model.nodes.length,4*n);
const solved=solveOffsetShellCases(prepared.model,prepared.pairs,prepared.fixedIds,prepared.tolerance);
assert.equal(solved.length,2);same(solved[0].appliedForce,[0,0,110+.2*(areaPolygon(20)-areaPolygon(10))]);same(solved[1].appliedForce,[0,0,-100]);
for(const r of solved){assert.ok(Number.isFinite(r.maximum.vonMises));assert.ok(Math.hypot(...r.forceResidual)<.5);assert.ok(Math.hypot(...r.momentResidual)<1);close(r.strainEnergy,r.externalWork,1e-5);}
assert.equal(solved[0].pressureApplied,true);assert.equal(solved[1].pressureApplied,false);
console.log('Stage51: explicit coupled shell case assembly, native pressure facets, end thrust and remesh intent');

// Exact same canonical FE assembly and loads, change only outer support to all translations.
const translationWorkspace=JSON.parse(JSON.stringify(ws));
translationWorkspace.bodies[0].intent.boundaries.find(x=>x.loopId===ho).condition='translations';
translationWorkspace.bodies[0].intent.boundaries.find(x=>x.loopId===ho).fixedTranslations=['x','y','z'];
const translated=buildNativeShellAssembly(translationWorkspace,current,tol,obs);
assert.equal(translated.fixedIds.length,0);
assert.equal(translated.model.constraints.length,3*n);
assert.ok(translated.model.constraints.every(c=>['UX','UY','UZ'].includes(c.dof)));
const translatedSolved=solveOffsetShellCases(translated.model,translated.pairs,translated.fixedIds,translated.tolerance);
assert.equal(translatedSolved.length,2);
for(const [i,r] of translatedSolved.entries()){
 assert.equal(r.reducedDofs,solved[i].reducedDofs+2*n);
 same(r.appliedForce,solved[i].appliedForce);
 assert.ok(Number.isFinite(r.maximum.vonMises));
 assert.ok(Math.hypot(...r.forceResidual)<.5);
 assert.ok(Math.hypot(...r.momentResidual)<1);
 close(r.strainEnergy,r.externalWork,1e-5);
}
assert.equal(translatedSolved[0].pressureApplied,true);
console.log('R6: coupled translation-only supports retained '+2*n+' free rotations; two signed equilibrium cases');

// Homogeneous stiffness scaling: same geometry and loads, twice E on both bodies.
const stiff=JSON.parse(JSON.stringify(translationWorkspace));for(const b of stiff.bodies){b.intent.elasticModulus*=2;b.intent.modellerMaterial=copiedMaterial({...b.intent,materialId:'explicit-benchmark-material'},b.bundle);}
const stiffPrepared=buildNativeShellAssembly(stiff,current,tol,obs),stiffSolved=solveOffsetShellCases(stiffPrepared.model,stiffPrepared.pairs,stiffPrepared.fixedIds,stiffPrepared.tolerance);
assert.ok(stiffPrepared.evidence.every(e=>e.linkedMaterialSource?.state==='copied-current-source'));
for(const [i,r] of stiffSolved.entries()){close(r.strainEnergy,translatedSolved[i].strainEnergy/2,1e-5);close(r.maximum.vonMises,translatedSolved[i].maximum.vonMises,1e-5);same(r.appliedForce,translatedSolved[i].appliedForce);assert.ok(Math.hypot(...r.forceResidual)<.5);}
console.log('R7: homogeneous doubled E halves strain energy under same loads; peak stress unchanged, 2 cases');

 // Actual production association and coupled solve on idealized annular plate and tube.
 // Analytic tessellation, not a Gmsh or exact CAD benchmark.
 const wallSurface=b=>{
  const vertices=[],triangles=[];
  for(const side of ['inner','outer']){
   const start=vertices.length/3;
   for(const [id,...p] of b.nodes){const q=b.nodeProperties.find(q=>q.nodeId===id);vertices.push(...p.map((x,i)=>x+q[side+'OffsetMm']*q.director[i]));}
   triangles.push(...b.triangles.flatMap(t=>t.map(id=>start+id-1)));
  }
  return {vertices,triangles};
 };
 const hostSurface=wallSurface(host),outerStart=hostSurface.triangles.length/3;
 for(let i=0;i<n;i++){const a=n+i,b=n+(i+1)%n,c=b+2*n,d=a+2*n;hostSurface.triangles.push(a,b,c,a,c,d);}
 const regionOwnership=[{id:'plate-inner',target:'host',role:'inner',state:'mapped',displayFaces:[{triangleStart:0,triangleCount:host.triangles.length}]},{id:'plate-end',target:'host',role:'end',state:'mapped',displayFaces:[{triangleStart:outerStart,triangleCount:2*n}]}];
 const physicalCurrent={...current,bodies:current.bodies.map(b=>({...b,surface:b.id==='host'?hostSurface:wallSurface(tube)})),regions:regionOwnership};
 const physicalTol={...tol,spatialToleranceMm:1e-6};
 const linkedWorkspace=JSON.parse(JSON.stringify(translationWorkspace)),physicalObs=inspectShellAssembly(linkedWorkspace,physicalCurrent,physicalTol),hostObs=physicalObs.find(b=>b.bodyId==='host');
 assert.ok(physicalObs.every(o=>o.review.results[0].bound));
 assert.equal(hostObs.regions.find(r=>r.id==='plate-inner').facetIds.length,host.triangles.length);
 const snapshot={revision:current.revision,sourceBinding:current.sourceBinding,regionOwnership,solverIntents:[{id:'plate-pressure',regionId:'plate-inner',kind:'pressure-intent',pressureMPa:.2,thrustBasis:'excluded',mapping:'mapped'},{id:'plate-support',regionId:'plate-end',kind:'support-intent',frame:'global',fixed:['x','y','z'],mapping:'mapped'}],assignments:[{target:'host',materialId:'linked-steel',thicknessMm:1,properties:{grade:'Analytic steel',source:'Explicit benchmark',elasticModulus:200000,poissonRatio:.3}}]};
 const h=linkedWorkspace.bodies.find(b=>b.bundle.bodyId==='host'),support=linkedShellSupport(snapshot,'host',ho,hostObs.review),material=linkedShellMaterial(snapshot,'host',hostObs.review),transfer=linkedShellPressure(snapshot,'host','plate-inner',hostObs);
 const boundary=h.intent.boundaries.find(a=>a.loopId===ho);
 Object.assign(boundary,{condition:support.condition,fixedTranslations:support.fixedTranslations,modellerSupport:copiedSupport(support,h.bundle,ho)});
 Object.assign(h.intent,material,{modellerMaterial:copiedMaterial(material,h.bundle)});
 const load=linkedWorkspace.cases[0].bodies.find(b=>b.bodyId==='host');load.pressureZones=adoptLinkedPressure({},transfer,current.revision,current.sourceBinding);
 const linkedPrepared=buildNativeShellAssembly(linkedWorkspace,physicalCurrent,physicalTol,physicalObs),linkedSolved=solveOffsetShellCases(linkedPrepared.model,linkedPrepared.pairs,linkedPrepared.fixedIds,linkedPrepared.tolerance);
 const evidence=linkedPrepared.evidence.find(e=>e.bodyId==='host'&&e.caseId==='LC1');
 assert.equal(evidence.linkedPressureSources[0].state,'copied-current-source');assert.equal(evidence.linkedMaterialSource.state,'copied-current-source');assert.equal(evidence.linkedSupportSources[0].state,'copied-current-source');
 assert.equal(evidence.wallPressureEvidence.length,host.triangles.length);assert.equal(evidence.thrusts.length,0);
 for(const [i,r] of linkedSolved.entries()){same(r.appliedForce,translatedSolved[i].appliedForce);assert.ok(Math.hypot(...r.forceResidual)<.5);assert.ok(Math.hypot(...r.momentResidual)<1);close(r.strainEnergy,r.externalWork,1e-5);}
 assert.equal(linkedSolved[0].pressureApplied,true);
 console.log('R9: 2 actual coupled solves with mapped physical pressure, source material and support; signed equilibrium verified');
