import assert from 'node:assert/strict';
import {positiveTetIntersection,auditMaterialIntersection} from '../src/app/modeller/material-intersection.js';
import {shellBoundaryTopology} from '../src/app/modeller/shell-boundary-topology.js';
import {modellerWrcCase} from '../src/app/modeller/wrc-case-export.js';
const a=[[0,0,0],[10,0,0],[0,10,0],[0,0,10]],move=d=>a.map(p=>p.map((v,i)=>v+d[i]));
const m=(bodyId,pts)=>({bodyId,nodes:pts.map((p,i)=>[i+1,...p]),tetrahedra:[[1,2,3,4]]});
assert.equal(positiveTetIntersection(a,move([2,2,2]),.001),true);
assert.equal(positiveTetIntersection(a,move([20,0,0]),.001),false);
assert.equal(positiveTetIntersection(a,[[0,0,0],[0,10,0],[10,0,0],[0,0,-10]],.001),false);
assert.equal(auditMaterialIntersection([m('a',a),m('b',move([2,2,2]))],.001).state,'overlap-detected');
assert.equal(auditMaterialIntersection([m('a',a),m('b',move([20,0,0]))],.001).state,'no-positive-intersection-detected');
const many=Array.from({length:20},(_,i)=>m('m'+i,move([i*20,0,0])));
assert.equal(auditMaterialIntersection(many,.001).state,'no-positive-intersection-detected');
assert.equal(auditMaterialIntersection([...many,m('wrong',move([102,2,2]))],.001).state,'overlap-detected');
assert.equal(auditMaterialIntersection([m('a',a)],undefined).state,'unavailable');
const nodes=new Map([[1,[0,0,0]],[2,[1,0,0]],[3,[1,1,0]],[4,[0,1,0]]]),properties=new Map([...nodes].map(([id])=>[id,{director:[0,0,1],outerOffsetMm:1,innerOffsetMm:-1}]));
const l=shellBoundaryTopology([[1,2,3],[1,3,4]],nodes,properties);
assert.equal(l.loops.length,1);assert.equal(l.loops[0].midLengthMm,4);assert.equal(l.loops[0].outerLengthMm,4);assert.equal(l.boundaryEdges,4);
assert.throws(()=>shellBoundaryTopology([[1,2,3],[1,4,3]],nodes,properties),/winding/);
const keys=['P','Vc','Vl','Mc','Ml','Mt'];
for(const angle of [0,90,180,270])for(let i=0;i<6;i++){
 const loads=Object.fromEntries(keys.map((k,j)=>[k,j===i?(i%2?-1:1)*(i+1)*100:0]));
 const plan={id:'screen',load:'LC',sourceRevision:7,state:'ready',input:{attachmentAngle:angle,loads,forceUnit:'N',momentUnit:'N·mm'},thrustBasis:'excluded'};
 const packet=modellerWrcCase(plan,'lafea-emp-app/wrc537-case/v1');
 assert.deepEqual(packet.case.loadCases[0].loads,loads);assert.equal(packet.case.attachmentAngle,angle);assert.equal(packet.modellerSource.sourceRevision,7);
}
assert.throws(()=>modellerWrcCase({state:'ready',input:{attachmentAngle:0,loads:{P:1}}},'case'),/Incomplete/);
console.log('Stage49: generalized tetra intersection, oriented shell loops and 24 signed WRC export cases');
