import assert from 'node:assert/strict';
import {buildOffsetTransform,expandOffset,reduceOffset,reduceElement} from '../src/core/local-shell/offset-coupling.js';
import {assembleSparseSymmetric,sparseMultiply,factorEnvelopeCholesky,solveEnvelopeCholesky} from '../src/core/lafea-linear-solve/index.js';

// Exact two-point spring-supported rigid-offset reference; no FE material or geometry approximation.
// Host directors z, attachment director x, separation d=(0,0,2).
const nodes=[
 {nodeId:'H',position:[0,0,0],director:[0,0,1],rotationBasis1:[1,0,0],rotationBasis2:[0,1,0]},
 {nodeId:'T',position:[0,0,2],director:[1,0,0],rotationBasis1:[0,1,0],rotationBasis2:[0,0,1]},
 {nodeId:'S',position:[3,0,0],director:[0,0,1],rotationBasis1:[1,0,0],rotationBasis2:[0,1,0]}
];
const pair={hostNode:'H',attachmentNode:'T',offset:[0,0,2]};
const near=(a,b,t=1e-10)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),'Expected '+b+' got '+a);
const T=buildOffsetTransform(nodes,[pair],['S'],1e-8);
assert.equal(T.size,6);
const diag=[2,3,4,11,13,5,6,7,17,19,23,29,31,37,41];
const indices=diag.map((_,i)=>i),local=indices.map(i=>indices.map(j=>i===j?diag[i]:0));
const K=assembleSparseSymmetric(T.size,[reduceElement(T,indices,local)]);
const expected=[[7,0,0,0,10,0],[0,9,0,-12,0,0],[0,0,11,0,0,0],[0,-12,0,35,0,0],[10,0,0,0,50,0],[0,0,0,0,0,19]];
for(let i=0;i<6;i++)for(let j=0;j<6;j++)near(K.rows[Math.max(i,j)].get(Math.min(i,j))??0,expected[i][j]);
const factor=factorEnvelopeCholesky(K.size,K.rows,{pivotTolerance:1e-13});
let cases=0;
for(const factorLoad of [1,-1,2]){
 const full=[0,0,0,0,0,10,12,14,16,18,0,0,0,0,0].map(v=>v*factorLoad);
 const f=reduceOffset(T,full);
 [10,12,14,-24,36,18].forEach((v,i)=>near(f[i],v*factorLoad));
 const q=solveEnvelopeCholesky(factor,f);
 [140/250,132/171,14/11,-72/171,152/250,18/19].forEach((v,i)=>near(q[i],v*factorLoad));
 const expanded=expandOffset(T,q);
 [q[0],q[1],q[2],q[3],q[4],q[0]+2*q[4],q[1]-2*q[3],q[2],q[4],q[5],0,0,0,0,0].forEach((v,i)=>near(expanded[i],v));
 sparseMultiply(K,q).forEach((v,i)=>near(v,f[i]));
 const energy=expanded.reduce((s,v,i)=>s+.5*diag[i]*v*v,0);
 const work=q.reduce((s,v,i)=>s+.5*v*f[i],0);
 near(energy,work);assert.ok(energy>0);
 cases++;
}
assert.equal(cases,3);
console.log('Exact offset-joint hand calculation: 3 signed/scaled loads, reduced stiffness, equilibrium and work passed');
