import assert from 'node:assert/strict';
import {solvePolygonDimensions} from '../src/app/modeller/dimensional-profile.js';
import {boxFaceFrame,boxRoleFromPlane} from '../src/app/modeller/box-face-frame.js';
import {analysisOwnership} from '../src/app/modeller/physical-shell-source.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
for(let i=0;i<12;i++){const w=10+i,h=20+i,seed=[[0,0],[w+.5,.3],[w-.1,h+.2],[.1,h-.2]],constraints=[{kind:'fixed',a:0,x:0,y:0},{kind:'horizontal',a:0,b:1},{kind:'vertical',a:1,b:2},{kind:'horizontal',a:2,b:3},{kind:'vertical',a:3,b:0},{kind:'distance',a:0,b:1,value:w},{kind:'distance',a:1,b:2,value:h}];const p=solvePolygonDimensions(seed,constraints,1e-8,500);assert.ok(p.converged);assert.ok(Math.abs(p.points[2][0]-w)<1e-6&&Math.abs(p.points[2][1]-h)<1e-6);}
const seed=[[0,0],[3,0],[3,4],[0,4]],constraints=[{kind:'fixed',a:0,x:0,y:0},{kind:'fixed',a:1,x:3,y:0},{kind:'distance',a:0,b:1,value:5}];
const bad=operations['dimensioned-extrude']({points:JSON.stringify(seed),constraints:JSON.stringify(constraints),tolerance:.001,maxIterations:20,depth:5},[]);
assert.equal(bad.dimensionStatus.state,'warning');assert.equal(bad.volume,60);
assert.throws(()=>solvePolygonDimensions(seed,[{kind:'horizontal',a:0,b:1}],.001,20));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
for(let i=0;i<20;i++){const host={op:'solid-box',params:{x:20+i,y:30+i,z:40+i}},role=['x-','x+','y-','y+','z-','z+'][i%6],p=boxFaceFrame(host,role,0,0,5),axis='xyz'.indexOf(role[0]),wanted=role[1]==='+'?host.params[role[0]]+5:-5;assert.equal(p.origin[axis],wanted);assert.equal(dot(cross(p.x,p.y),p.z),1);}
assert.throws(()=>boxFaceFrame({op:'solid-sphere'},'x+',0,0,0));
assert.throws(()=>boxRoleFromPlane({op:'solid-box',params:{x:2,y:3,z:4}},{origin:[1,0,0],normal:[1,0,0]},2));
const mdl={features:[{id:'a',inputs:['h']},{id:'b',inputs:['wrong']},{id:'c',inputs:['t']}]},vals=new Map([['a',{kind:'engineering-assignment',material:'A',thickness:8}],['b',{kind:'engineering-assignment',material:'B',thickness:3}],['c',{kind:'engineering-assignment',material:'C',thickness:2}]]);
const own=analysisOwnership(mdl,vals,['h'],['t'],{kind:'annular-sweep',section:{outer:100,inner:90}},{kind:'annular-sweep',section:{outer:10,inner:8}});
assert.deepEqual(own.assignments.map(a=>a.id),['a','c']);assert.equal(own.warnings.length,1);
console.log('Associative dimensions, box roles and physical source ownership passed');
