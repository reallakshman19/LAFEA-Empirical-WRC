import assert from 'node:assert/strict';
import {commonTrace,refineCommonTrace} from '../src/app/modeller/common-shell-trace.js';
import {auditNativeShell,reviewNativeShellHandoff} from '../src/app/modeller/native-shell-handoff.js';
import {nativeShellAnalysisRecords} from '../src/app/modeller/native-shell-analysis-records.js';
import {nativeLoopPairs} from '../src/app/modeller/native-shell-joints.js';
import {shellMeshSettings} from '../src/app/modeller/native-shell-body-editor.js';
import {proposeCommonShellTrace} from '../src/app/modeller/common-shell-refinement.js';
import {inspectShellAssembly,buildNativeShellAssembly} from '../src/app/modeller/native-shell-assembly.js';
const close=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' vs '+b);
const square=[[0,0,0],[4,0,0],[4,4,0],[0,4,0]],detailed=square.flatMap((p,i)=>[p,p.map((x,k)=>(x+square[(i+1)%4][k])/2)]);
const make=(id,points,z=0)=>({schema:'local-stress-shell-mesh-handoff/1',bodyId:id,sourceRevision:1,sourceBinding:'same-source',units:{length:'mm'},referenceAreaMm2:16,referenceVolumeMm3:32,nodes:[...points.map((p,i)=>[i+1,p[0],p[1],z]),[points.length+1,2,2,z]],triangles:points.map((_,i)=>[i+1,(i+1)%points.length+1,points.length+1]),nodeProperties:Array.from({length:points.length+1},(_,i)=>({nodeId:i+1,director:[0,0,1],outerOffsetMm:1,innerOffsetMm:-1,thicknessMm:2}))});
const a=make('a',square),b=make('b',detailed,.5);
const tol={areaRelativeTolerance:1e-7,referenceRelativeTolerance:1e-7};
const loop=b=>{const l=auditNativeShell(b,tol).termination.loops[0],nodes=new Map(b.nodes.map(([id,...p])=>[id,p]));return {...l,nodes:l.nodeIds.map(id=>({id,position:nodes.get(id),director:[0,0,1]}))};};
const al=loop(a),bl=loop(b),settings={maxOffsetMm:1,minTriangleQuality:.1};
const result=refineCommonTrace(a,b,al,bl,settings);
assert.equal(result.pairs,8);assert.equal(result.a.addedNodes,4);assert.equal(result.b.addedNodes,0);assert.equal(result.a.addedFacets,4);
close(auditNativeShell(result.a.bundle,tol).areaMm2,16);close(auditNativeShell(result.b.bundle,tol).areaMm2,16);
assert.deepEqual(result.a.bundle.nodes.slice(0,a.nodes.length),a.nodes);
assert.equal(a.nodes.length,5);assert.equal(result.a.bundle.nodeProperties.length,result.a.bundle.nodes.length);
assert.throws(()=>refineCommonTrace(a,b,al,bl,{...settings,maxOffsetMm:.1}),/offset/);
assert.throws(()=>refineCommonTrace(a,b,al,bl,{...settings,minTriangleQuality:.99}),/quality/);
assert.throws(()=>commonTrace(al,{nodes:bl.nodes.map(n=>({...n,position:[n.position[0]+10,n.position[1],n.position[2]]}))},1),/offset/);
assert.throws(()=>refineCommonTrace(a,b,al,bl,{...settings,minTriangleQuality:null}),/threshold/);
assert.equal(commonTrace(al,{nodes:[...bl.nodes].reverse()},1).pairs.length,8);
const current={revision:1,sourceBinding:'same-source',bodies:[a,b].map(x=>({id:x.bodyId,volumeMm3:32})),regions:[]};
const review=reviewNativeShellHandoff(a,current,tol);
const intent={materialLabel:'Steel',elasticModulus:200000,poissonRatio:.3,nominalThicknessMm:3,pressureSense:'none',boundaries:[{loopId:al.id,role:'remote-cut',condition:'wrench',reference:[2,2,0],force:[-4,8,12],moment:[5,-10,15]}]};
const records=nativeShellAnalysisRecords(a,review,intent);
assert.equal(records.evidence.thicknessReconciliation.maxAbsoluteDifferenceMm,1);assert.ok(records.elements.every(e=>e.thickness===2));
records.evidence.wrenches[0].appliedForce.forEach((v,i)=>close(v,intent.boundaries[0].force[i]));
records.evidence.wrenches[0].appliedMoment.forEach((v,i)=>close(v,intent.boundaries[0].moment[i]));
assert.throws(()=>nativeShellAnalysisRecords(a,review,{...intent,nominalThicknessMm:-2}),/Nominal/);
assert.throws(()=>nativeShellAnalysisRecords(a,review,{...intent,boundaries:[{...intent.boundaries[0],force:[1,null,2]}]}),/finite/);
assert.throws(()=>nativeShellAnalysisRecords(a,review,{...intent,elasticModulus:null}),/material/);
assert.equal(nativeShellAnalysisRecords(a,review,{...intent,nominalThicknessMm:null}).evidence.thicknessReconciliation.maxAbsoluteDifferenceMm,null);
const ws={bodies:[{bundle:a,targetMeshSizeMm:1},{bundle:b,targetMeshSizeMm:2}]};
assert.deepEqual(shellMeshSettings(ws).bodySizes,{a:1,b:2});
assert.throws(()=>shellMeshSettings({bodies:[{bundle:a,targetMeshSizeMm:-1}]}),/positive/);
assert.throws(()=>shellMeshSettings({bodies:[{bundle:a,targetMeshSizeMm:1},{bundle:{...b,sourceRevision:2},targetMeshSizeMm:2}]}),/source/);
assert.throws(()=>shellMeshSettings({bodies:[]}),/at least one/);
assert.deepEqual(shellMeshSettings({bodies:[{bundle:a,targetMeshSizeMm:null},{bundle:b,targetMeshSizeMm:2}]}).bodySizes,{b:2});
assert.equal(shellMeshSettings(ws).sourceBinding,'same-source');
// Nonmatching annular plate and square tube, with independently discretized but same polygonal trace.
const outer=[[-4,-4,0],[4,-4,0],[4,4,0],[-4,4,0]],inner=outer.map(p=>p.map(v=>v/2));
const hnodes=[...inner,...outer],ht=[];
for(let i=0;i<4;i++){const a=i+1,b=(i+1)%4+1;ht.push([a,a+4,b+4],[a,b+4,b]);}
const fine=inner.flatMap((p,i)=>[p,p.map((x,k)=>(x+inner[(i+1)%4][k])/2)]),tnodes=[...fine.map(p=>[p[0],p[1],.5]),...fine.map(p=>[p[0],p[1],5])],tt=[];
for(let i=0;i<8;i++){const a=i+1,b=(i+1)%8+1;tt.push([a,b,b+8],[a,b+8,a+8]);}
const body=(id,points,tris,area,tube)=>({...a,bodyId:id,referenceAreaMm2:area,referenceVolumeMm3:area*2,nodes:points.map((p,i)=>[i+1,...p]),triangles:tris,nodeProperties:points.map((p,i)=>({nodeId:i+1,director:tube?[p[0]/Math.hypot(p[0],p[1]),p[1]/Math.hypot(p[0],p[1]),0]:[0,0,1],outerOffsetMm:1,innerOffsetMm:-1,thicknessMm:2}))});
const host=body('host',hnodes,ht,48,false),tube=body('tube',tnodes,tt,72,true);
const c={...current,bodies:[host,tube].map(b=>({id:b.bodyId,volumeMm3:b.referenceVolumeMm3}))};
const draft={schema:'native-shell-assembly-workspace/1',bodies:[host,tube].map(bundle=>({bundle,intent:{...intent,nominalThicknessMm:2,boundaries:[]}})),joints:[],cases:[{id:'LC',bodies:[]}]};
const obs=inspectShellAssembly(draft,c,tol);
const hi=obs[0].loops.find(l=>l.nodeIds.every(id=>id<=4)),ho=obs[0].loops.find(l=>l.nodeIds.every(id=>id>4)),tl=obs[1].loops.find(l=>l.nodeIds.every(id=>id<=8)),tu=obs[1].loops.find(l=>l.nodeIds.every(id=>id>8));
draft.bodies[0].intent.boundaries=[{loopId:hi.id,role:'weld',condition:'free'},{loopId:ho.id,role:'remote-cut',condition:'fixed'}];
draft.bodies[1].intent.boundaries=[{loopId:tl.id,role:'weld',condition:'free'},{loopId:tu.id,role:'free-end',condition:'free'}];
draft.joints=[{aBody:'host',aLoop:hi.id,bBody:'tube',bLoop:tl.id,maxOffsetMm:1,directorSinTolerance:.01}];
assert.throws(()=>nativeLoopPairs({bodyId:'host',nodes:hi.nodes},{bodyId:'tube',nodes:tl.nodes},draft.joints[0]),/equally/);
const proposal=proposeCommonShellTrace(draft,c,tol,{jointIndex:0,minTriangleQuality:.1,associationToleranceMm:.001});
assert.equal(proposal.pairCount,8);assert.equal(proposal.reviews[0].addedNodes,4);assert.equal(draft.bodies[0].bundle.nodes.length,8);
// Sharp square corners have cos(45°)=0.707 director alignment; the existing
// minimum is 0.8. Preserve refinement checks, and explicitly reject this
// incompatible shell idealization instead of changing the solver threshold.
assert.throws(()=>buildNativeShellAssembly(proposal.workspace,c,tol),/incoherent director alignment/);
// Separate compatible curved shell: an octagonal trace, cos(22.5°)>0.8.
const outer8=Array.from({length:8},(_,i)=>[4*Math.cos(i*Math.PI/4),4*Math.sin(i*Math.PI/4),0]);
const inner8=outer8.map(p=>p.map(x=>x/2)),ht8=[];
for(let i=0;i<8;i++){const a=i+1,b=(i+1)%8+1;ht8.push([a,a+8,b+8],[a,b+8,b]);}
const fine8=inner8.flatMap((p,i)=>[p,p.map((x,k)=>(x+inner8[(i+1)%8][k])/2)]),n8=fine8.length;
const tn8=[...fine8.map(p=>[p[0],p[1],.5]),...fine8.map(p=>[p[0],p[1],5])],tt8=[];
for(let i=0;i<n8;i++){const a=i+1,b=(i+1)%n8+1;tt8.push([a,b,b+n8],[a,b+n8,a+n8]);}
const area8=ps=>Math.abs(ps.reduce((s,p,i)=>{const q=ps[(i+1)%ps.length];return s+p[0]*q[1]-q[0]*p[1];},0))/2;
const perimeter8=ps=>ps.reduce((s,p,i)=>s+Math.hypot(...p.map((x,j)=>x-ps[(i+1)%ps.length][j])),0);
const host8=body('host8',[...inner8,...outer8],ht8,area8(outer8)-area8(inner8),false);
const tube8=body('tube8',tn8,tt8,perimeter8(inner8)*4.5,true);
const c8={...c,bodies:[host8,tube8].map(b=>({id:b.bodyId,volumeMm3:b.referenceVolumeMm3}))};
const draft8={...draft,bodies:[host8,tube8].map(bundle=>({bundle,intent:{...intent,nominalThicknessMm:2,boundaries:[]}})),joints:[]};
const obs8=inspectShellAssembly(draft8,c8,tol);
const hi8=obs8[0].loops.find(l=>l.nodeIds.every(id=>id<=8)),ho8=obs8[0].loops.find(l=>l.nodeIds.every(id=>id>8)),tl8=obs8[1].loops.find(l=>l.nodeIds.every(id=>id<=n8)),tu8=obs8[1].loops.find(l=>l.nodeIds.every(id=>id>n8));
draft8.bodies[0].intent.boundaries=[{loopId:hi8.id,role:'weld',condition:'free'},{loopId:ho8.id,role:'remote-cut',condition:'fixed'}];
draft8.bodies[1].intent.boundaries=[{loopId:tl8.id,role:'weld',condition:'free'},{loopId:tu8.id,role:'free-end',condition:'free'}];
draft8.joints=[{aBody:'host8',aLoop:hi8.id,bBody:'tube8',bLoop:tl8.id,maxOffsetMm:1,directorSinTolerance:.01}];
const proposal8=proposeCommonShellTrace(draft8,c8,tol,{jointIndex:0,minTriangleQuality:.1,associationToleranceMm:.001});
assert.equal(proposal8.pairCount,16);assert.equal(proposal8.reviews[0].addedNodes,8);
const prepared=buildNativeShellAssembly(proposal8.workspace,c8,tol);
assert.equal(prepared.pairs.length,16);assert.ok(prepared.model.elements.length>ht8.length+tt8.length);
console.log('Stage52 common native trace refinement, remote wrench, body sizing and actual assembly preparation');
