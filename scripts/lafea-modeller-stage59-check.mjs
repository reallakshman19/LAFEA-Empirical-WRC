import assert from 'node:assert/strict';
import {inspectInteriorTraces,validateJointTraceKinds} from '../src/app/modeller/native-shell-interior-trace.js';
import {initialNativeJointJob,nativeReturnedJointCandidates} from '../src/app/modeller/native-shell-initial-joint.js';
import {distributeBoundaryWrench} from '../src/app/modeller/boundary-wrench.js';
import {physicalFacetGeneralizedLoads} from '../src/app/modeller/native-shell-physical-reference.js';
const inner=[[-2,-2,0],[2,-2,0],[2,2,0],[-2,2,0]],outer=inner.map(p=>p.map(x=>x*2)),points=[...inner,...outer,[0,0,0]],triangles=[];
for(let i=0;i<4;i++){const a=i+1,b=(i+1)%4+1;triangles.push([a,a+4,b+4],[a,b+4,b],[9,a,b]);}
const jid='initial-native-pair:'+JSON.stringify(['host','attachment']);
const trace={jointId:jid,traceTopology:'interior',attachmentBodyId:'attachment',state:'native-trace-meshed',commonStationPlan:true,nodeIds:[1,2,3,4],stations:inner.map((p,i)=>[i+1,...p]),requestedSegments:4,actualSegments:4,toleranceMm:.001,maxOffsetMm:1,selection:'native-pair'};
const host={bodyId:'host',sourceBinding:'source',sourceRevision:1,nodes:points.map((p,i)=>[i+1,...p]),nodeProperties:points.map((p,i)=>({nodeId:i+1,director:[0,0,1]})),triangles,nativeJointTraces:[trace]};
const tr=inspectInteriorTraces(host)[0];assert.equal(tr.midLengthMm,16);
assert.equal(inspectInteriorTraces({...host,triangles:triangles.filter(t=>!t.includes(9))}).length,0);
assert.equal(inspectInteriorTraces({...host,triangles:triangles.filter(t=>JSON.stringify(t)!==JSON.stringify([9,1,2]))}).length,0);
assert.equal(inspectInteriorTraces({...host,nativeJointTraces:[{...trace,stations:trace.stations.map(([id,x,y,z])=>[id,x+2,y,z])}]}).length,0);
assert.equal(inspectInteriorTraces({...host,nativeJointTraces:[trace,trace]}).length,0);
assert.throws(()=>validateJointTraceKinds({hostTraceKind:'interior',bBody:'foreign'},tr,{id:'edge-loop-1'}),/matching attachment/);
assert.throws(()=>validateJointTraceKinds({bBody:'attachment'},tr,{id:'edge-loop-1'}),/Explicit interior/);
const attachment={bodyId:'attachment',sourceBinding:'source',sourceRevision:1,nodes:inner.map((p,i)=>[i+1,p[0],p[1],.5]),nativeJointTraces:[{...trace,traceTopology:'boundary',attachmentBodyId:null,stations:inner.map((p,i)=>[i+1,p[0],p[1],.5])}]};
const obs=[{bodyId:'host',review:{results:[{bound:true}]},loops:[],interiorTraces:[tr]},{bodyId:'attachment',review:{results:[{bound:true}]},loops:[{id:'edge-loop-1',nodeIds:[1,2,3,4]}]}];
const candidate=nativeReturnedJointCandidates({bodies:[{bundle:host},{bundle:attachment}]},obs,.001)[0];assert.equal(candidate.hostTraceKind,'interior');assert.equal(candidate.maxActualOffsetMm,.5);
const job=initialNativeJointJob({settings:{jointTraces:{}}},['host','attachment'],'host','attachment',{hostTraceKind:'interior',segments:24,witnessSamples:96,toleranceMm:.001,maxOffsetMm:1});
assert.equal(job.settings.jointTraces.host[0].traceTopology,'interior');assert.equal(job.settings.jointTraces.host[0].attachmentBodyId,'attachment');
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const close=(a,b)=>a.forEach((x,i)=>assert.ok(Math.abs(x-b[i])<=1e-8*Math.max(1,Math.abs(b[i])),x+' vs '+b[i]));
const rings=[Array.from({length:12},(_,i)=>[4*Math.cos(i*Math.PI/6),4*Math.sin(i*Math.PI/6),0]),Array.from({length:15},(_,i)=>[12,6*Math.cos(i*2*Math.PI/15),3*Math.sin(i*2*Math.PI/15)]),Array.from({length:18},(_,i)=>[5*Math.cos(i*Math.PI/9),5*Math.sin(i*Math.PI/9),2+.3*Math.cos(i*2*Math.PI/9)])];
let signed=0,pressureCases=0;
for(const ps of rings)for(const ref of [[0,0,0],[3,-7,11]])for(let k=0;k<6;k++)for(const sign of [-1,1]){
 const f=[0,0,0],m=[0,0,0];if(k<3)f[k]=sign*1234;else m[k-3]=sign*5678;
 const w=distributeBoundaryWrench(ps.map((position,id)=>({position,id})),ref,f,m);
 close(w.nodal.reduce((n,r)=>add(n,r.force),[0,0,0]),f);
 close(w.nodal.reduce((n,r,i)=>add(n,cross(sub(ps[i],ref),r.force)),[0,0,0]),m);signed++;
}
const qpts=[[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3]];
for(const ps of [[[0,0,0],[3,0,0],[0,2,0]],[[0,0,0],[4,0,0],[1,3,0]],[[10,-4,3],[14,-3,3],[9,0,3]]])for(const sign of [-1,1])for(const offset of [0,.7]){
 const refs=ps.map((position,i)=>({id:String(i+1),position,rotationBasis1:[1,0,0],rotationBasis2:[0,1,0]}));
 const offsets=[.4,1.2,2.1].map(z=>[0,0,z+offset]),wall=ps.map((p,i)=>add(p,offsets[i])),pressure=7;
 const F=mul(cross(sub(wall[1],wall[0]),sub(wall[2],wall[0])),.5*pressure*sign);
 const exact=ps.map((_,i)=>qpts.reduce((a,N)=>{const e=N.reduce((v,n,k)=>add(v,mul(offsets[k],n)),[0,0,0]);return add(a,mul(cross(e,F),N[i]/3))},[0,0,0]));
 const got=physicalFacetGeneralizedLoads(wall,refs,pressure,sign>0?'ALONG_ELEMENT_NORMAL':'OPPOSITE_ELEMENT_NORMAL');
 got.nodal.forEach((n,i)=>close([n.m1,n.m2],exact[i].slice(0,2)));close(got.forceResidual,[0,0,0]);close(got.momentResidual,[0,0,0]);pressureCases++;
}
assert.equal(signed,72);assert.equal(pressureCases,12);
console.log(JSON.stringify({check:'native-interior-and-consistent-wall-traction',signed,pressureCases}));
