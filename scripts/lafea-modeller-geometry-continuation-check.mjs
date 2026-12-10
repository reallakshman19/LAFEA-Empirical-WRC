import assert from 'node:assert/strict';
import {workplane,sectorProfile} from '../src/app/modeller/workplane.js';
import {padSpec} from '../src/app/modeller/pad-geometry.js';
import {assignmentConsistency} from '../src/app/modeller/engineering-ownership.js';
import {segmentProximity} from '../src/app/modeller/screen-edge-pick.js';
for(let i=1;i<=12;i++){const radius=i+4,depth=i+1,angle=15*i;assert.ok(Math.abs(sectorProfile({radius,depth,angle}).volume-Math.PI*radius*radius*depth*angle/360)<1e-8);}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
for(const n of [[1,0,0],[0,1,0],[0,0,1],[1,2,3],[-1,1,2]]){const q=workplane({ox:3,oy:4,oz:5,ux:1,uy:3,uz:4,nx:n[0],ny:n[1],nz:n[2]});assert.ok(Math.abs(dot(q.x,q.y))+Math.abs(dot(q.x,q.z))+Math.abs(dot(q.y,q.z))<1e-12&&Math.abs(dot(q.z,n)-Math.hypot(...n))<1e-12);}
assert.throws(()=>workplane({ox:0,oy:0,oz:0,ux:0,uy:0,uz:1,nx:0,ny:0,nz:2}));
assert.throws(()=>sectorProfile({radius:10,depth:4,angle:360}));assert.throws(()=>padSpec(10,9,4));
assert.equal(segmentProximity(1,1,0,0,0,0),null);assert.equal(segmentProximity(5,3,0,0,10,0).distance,3);assert.equal(segmentProximity(12,0,0,0,10,0).t,1);
for(let i=1;i<=6;i++){const p=padSpec(10,12+i,3+i);assert.equal(p.outerRadius-p.thickness,10);assert.equal(p.bandThickness,3+i);}
const values=new Map([['h',{kind:'sphere-shell',outer:100,inner:90}]]);
assert.equal(assignmentConsistency([{id:'m',target:'h',thicknessMm:8}],values).length,1);assert.equal(assignmentConsistency([{id:'m',target:'h',thicknessMm:10}],values).length,0);
console.log('PASS workplane, exact sector, pad geometry and assignment consistency');
