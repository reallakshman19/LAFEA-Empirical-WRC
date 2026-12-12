import assert from 'node:assert/strict';
import {explicitPressureZones} from '../src/app/modeller/native-shell-pressure.js';
import {transferWallPressure} from '../src/app/modeller/native-shell-physical-reference.js';
import {physicalFacetGeneralizedLoads} from '../src/app/modeller/native-shell-physical-reference.js';
import {interfaceLineResultants} from '../src/app/modeller/native-shell-line-results.js';
import {initialNativeJointJob,nativeReturnedJointCandidates} from '../src/app/modeller/native-shell-initial-joint.js';
import {workspaceStamp,matchesWorkspaceStamp,proposeBatchRemesh} from '../src/app/modeller/native-shell-workspace.js';
const eq=(a,b)=>a.forEach((x,i)=>assert.ok(Math.abs(x-b[i])<1e-8*Math.max(1,Math.abs(b[i])),x+' vs '+b[i]));
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const ref=[[0,0,0],[3,0,0],[0,2,0]].map((position,i)=>({id:String(i+1),position,rotationBasis1:[1,0,0],rotationBasis2:[0,1,0]}));
for(const side of [-1,1]){
 const wall=ref.map((r,i)=>[r.position[0],r.position[1],side*(1+i*.2)]);
 for(const sense of ['ALONG_ELEMENT_NORMAL','OPPOSITE_ELEMENT_NORMAL']){
  const pressure=7,w=physicalFacetGeneralizedLoads(wall,ref,pressure,sense);
  const force=mul(cross(sub(wall[1],wall[0]),sub(wall[2],wall[0])),pressure*(sense==='ALONG_ELEMENT_NORMAL'?.5:-.5));
  const centroid=mul(wall.reduce(add,[0,0,0]),1/3);
  const actualF=w.nodal.reduce((s,n)=>add(s,n.force),[0,0,0]);
  const actualM=w.nodal.reduce((s,n,i)=>add(s,add(cross(ref[i].position,n.force),[n.m1,n.m2,0])),[0,0,0]);
  eq(actualF,force);eq(actualM,cross(centroid,force));eq(w.momentResidual,[0,0,0]);assert.ok(w.nodal.some(n=>Math.abs(n.m1)+Math.abs(n.m2)>0));
 }
}
assert.throws(()=>physicalFacetGeneralizedLoads([ref[0].position,ref[0].position,ref[2].position],ref,7,'ALONG_ELEMENT_NORMAL'),/Degenerate/);
assert.throws(()=>physicalFacetGeneralizedLoads(ref.map(r=>r.position),ref,-7,'ALONG_ELEMENT_NORMAL'),/magnitude/);
const square=[[0,0,0],[2,0,0],[2,2,0],[0,2,0]],nodes=square.flatMap((p,i)=>[{nodeId:'h'+i,position:p,director:[0,0,1]},{nodeId:'a'+i,position:add(p,[0,0,1]),director:[1,0,0]}]);
const group={nodeReactions:square.map((_,i)=>({host:{nodeId:'h'+i,force:[10,20,30],nodalMoment:[4,5,6]},attachment:{nodeId:'a'+i,force:[-10,-20,-30],nodalMoment:[-24,5,-6]}}))};
const line=interfaceLineResultants(nodes,group);assert.equal(line.state,'recovered');assert.equal(line.lengthMm,8);
eq(line.stations.reduce((s,r)=>add(s,mul(r.host.forcePerMm.map((_,j)=>r.basis.reduce((v,b,k)=>v+b[j]*r.host.forcePerMm[k],0)),r.tributaryLengthMm)),[0,0,0]),[40,80,120]);
for(const r of line.stations){assert.equal(r.tributaryLengthMm,2);assert.ok(r.basis.every(v=>Math.abs(Math.hypot(...v)-1)<1e-12));eq(r.host.forcePerMm.map((x,i)=>x+r.attachment.forcePerMm[i]),[0,0,0]);eq(r.host.momentPerMm.map((x,i)=>x+r.attachment.momentPerMm[i]),[0,0,0]);}
assert.equal(interfaceLineResultants(nodes,{nodeReactions:group.nodeReactions.slice(0,2)}).state,'unavailable');
const badNodes=nodes.map(n=>n.nodeId==='h1'?{...n,position:square[0]}:n);assert.equal(interfaceLineResultants(badNodes,group).state,'unavailable');
const job={settings:{jointTraces:{}}},settings={segments:24,witnessSamples:64,toleranceMm:.1,maxOffsetMm:1};
const planned=initialNativeJointJob(job,['a','b'],'a','b',settings);
assert.equal(planned.settings.jointTraces.a[0].selection,'native-pair');assert.equal(planned.settings.jointTraces.b[0].jointId,planned.settings.jointTraces.a[0].jointId);assert.deepEqual(job.settings.jointTraces,{});
assert.throws(()=>initialNativeJointJob(job,['a','b'],'a','a',settings),/distinct/);
assert.throws(()=>initialNativeJointJob(job,['a','b'],'a','foreign',settings),/distinct/);
assert.throws(()=>initialNativeJointJob(job,['a','b'],'a','b',{...settings,segments:1}),/counts/);
const makeBody=(id,z)=>({bodyId:id,sourceBinding:'source',sourceRevision:1,nodes:square.map((p,i)=>[i+1,p[0],p[1],z]),nativeJointTraces:[{...planned.settings.jointTraces[id][0],state:'native-trace-meshed',commonStationPlan:true,nodeIds:[1,2,3,4],stations:square.map((p,i)=>[i+1,p[0],p[1],z])}]});
const a=makeBody('a',0),b=makeBody('b',.5);
const ws={bodies:[{bundle:a,intent:{boundaries:[{loopId:'la',role:'weld'}]}},{bundle:b,intent:{boundaries:[]}}],joints:[],cases:[]};
const observe=(bodyId,id,z)=>({bodyId,review:{currentSource:true,sourceBinding:'source',currentRevision:1,results:[{id:bodyId,state:'audited',bound:true}]},loops:[{id,nodeIds:[1,2,3,4],points:square.map(p=>[p[0],p[1],z])}]});
const observed=[observe('a','la',0),observe('b','lb',.5)];
assert.equal(nativeReturnedJointCandidates(ws,observed,.01).length,1);
const corrupt={...b,nativeJointTraces:[{...b.nativeJointTraces[0],nodeIds:[1,3,2,4]}]};
assert.equal(nativeReturnedJointCandidates({...ws,bodies:[ws.bodies[0],{bundle:corrupt,intent:{boundaries:[]}}]},observed,.01).length,0);
const wrong={...b,nativeJointTraces:[{...b.nativeJointTraces[0],stations:b.nativeJointTraces[0].stations.map(([id,x,y,z])=>[id,x+1,y,z])}]};
assert.equal(nativeReturnedJointCandidates({...ws,bodies:[ws.bodies[0],{bundle:wrong,intent:{boundaries:[]}}]},observed,.01).length,0);
const stamp=workspaceStamp(ws);assert.equal(matchesWorkspaceStamp(ws,stamp),true);assert.equal(matchesWorkspaceStamp({...ws,bodies:[{...ws.bodies[0],bundle:{...a}},ws.bodies[1]]},stamp),false);
assert.equal(matchesWorkspaceStamp({...ws,cases:[{id:'changed'}]},stamp),false);
assert.equal(matchesWorkspaceStamp({...ws,bodies:[{...ws.bodies[0],intent:{boundaries:[]}},ws.bodies[1]]},stamp),false);
const replaced={...a,meshSizeMm:1},replacementObs=observe('a','la-new',0);
const proposal=proposeBatchRemesh(ws,[replaced],observed,[replacementObs],.01);
assert.equal(proposal.state,'proposed');assert.equal(proposal.workspace.bodies[0].intent.boundaries[0].loopId,'la-new');assert.equal(ws.bodies[0].intent.boundaries[0].loopId,'la');assert.equal(proposal.workspace.bodies[1].bundle,b);assert.equal(proposeBatchRemesh(ws,[replaced],observed,[{...replacementObs,review:{...replacementObs.review,sourceBinding:'foreign'}}],.01).state,'unresolved');
assert.throws(()=>proposeBatchRemesh(ws,[replaced,replaced],observed,[replacementObs],.01),/unique/);


 // Stage56: individually valid returned loops do not prove the physical pair.
 const translated=(body,dx)=>({...body,nodes:body.nodes.map(([id,x,y,z])=>[id,x+dx,y,z]),nativeJointTraces:body.nativeJointTraces.map(tr=>({...tr,stations:tr.stations.map(([id,x,y,z])=>[id,x+dx,y,z])}))});
 const returned=(host,attachment)=>nativeReturnedJointCandidates({...ws,bodies:[{...ws.bodies[0],bundle:host},{...ws.bodies[1],bundle:attachment}]},observed,.01);
 assert.equal(returned(a,b)[0].maxActualOffsetMm,.5);
 assert.deepEqual(returned(a,b)[0].stationPairs,[[1,1],[2,2],[3,3],[4,4]]);
 assert.equal(returned(a,translated(b,10)).length,0);
 const withLimit=(body,limit)=>({...body,nativeJointTraces:body.nativeJointTraces.map(tr=>({...tr,maxOffsetMm:limit}))});
 assert.equal(returned(withLimit(a,4),withLimit(b,4)).length,0);
 assert.equal(returned(a,{...b,nativeJointTraces:[{...b.nativeJointTraces[0],requestedSegments:8}]}).length,0);
 assert.equal(returned(a,{...b,sourceRevision:2}).length,0);
 assert.equal(returned(a,{...b,sourceBinding:'foreign'}).length,0);
 const reordered={...b,nativeJointTraces:[{...b.nativeJointTraces[0],nodeIds:[3,2,1,4]}]};
 assert.deepEqual(returned(a,reordered)[0].stationPairs,[[1,1],[2,2],[3,3],[4,4]]);
 assert.equal(returned(translated(a,10),translated(b,10))[0].maxActualOffsetMm,.5);
 assert.equal(returned(withLimit(a,Infinity),withLimit(b,Infinity)).length,0);

// Stage57: simultaneous physical wall pressure; no duplicate reference loads.
const pressureElements57=[{elementId:'facet-0',nodeIds:['1','2','3']}];
const innerZone57={regionId:'whole-body',wallSide:'inner',pressure:7,sense:'ALONG_ELEMENT_NORMAL'};
const outerZone57={...innerZone57,wallSide:'outer',pressure:2,sense:'OPPOSITE_ELEMENT_NORMAL'};
const dual57=explicitPressureZones(pressureElements57,[innerZone57,outerZone57],new Map());
assert.equal(dual57.length,2);assert.equal(new Set(dual57.map(l=>l.pressureLoadId)).size,2);
assert.throws(()=>explicitPressureZones(pressureElements57,[innerZone57,innerZone57],new Map()),/Overlapping/);
assert.throws(()=>explicitPressureZones(pressureElements57,[innerZone57,{...outerZone57,wallSide:'reference'}],new Map()),/Overlapping/);
assert.throws(()=>explicitPressureZones(pressureElements57,[{...innerZone57,wallSide:'invalid'}],new Map()),/wall side/);
const xy57=[[0,0,0],[3,0,0],[0,2,0]],bundle57={nodes:xy57.map((p,i)=>[i+1,...p]),nodeProperties:xy57.map((_,i)=>({nodeId:i+1,director:[0,0,1],outerOffsetMm:1,innerOffsetMm:-1}))};
const records57={nodes:xy57.map((position,i)=>({nodeId:String(i+1),position,rotationBasis1:[1,0,0],rotationBasis2:[0,1,0]})),elements:pressureElements57};
const evaluate57=loads=>transferWallPressure(bundle57,records57,loads,l=>l.wallSide??null);
const total57=o=>o.nodalLoads.reduce((a,n)=>a.map((x,i)=>x+[n.fx,n.fy,n.fz][i]),[0,0,0]);
assert.deepEqual(total57(evaluate57(dual57)).map(x=>Math.round(x*1e8)/1e8),[0,0,15]);assert.equal(evaluate57(dual57).evidence.length,2);
assert.deepEqual(total57(evaluate57([...dual57].reverse())).map(x=>Math.round(x*1e8)/1e8),[0,0,15]);
assert.ok(total57(evaluate57(explicitPressureZones(pressureElements57,[innerZone57,{...outerZone57,pressure:7}],new Map()))).every(x=>Math.abs(x)<1e-8));
