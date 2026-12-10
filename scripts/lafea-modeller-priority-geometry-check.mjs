import assert from 'node:assert/strict';
import {nativeEdges,currentEdge} from '../src/app/modeller/edge-picking.js';
import {polygonProfile} from '../src/app/modeller/polygon-profile.js';
const mesh={"lines":[0,0,0,3,0,0,3,0,0,3,4,0],"edgeGroups":[{"start":0,"count":2,"edgeId":21},{"start":2,"count":2,"edgeId":22}]},meta=[{"edgeId":21,"type":"LINE","length":3},{"edgeId":22,"type":"LINE","length":4}];
const good=nativeEdges(mesh,meta);
assert.equal(good.groups[1].start,2);assert.equal(good.groups[1].length,4);
assert.equal(nativeEdges({...mesh,edgeGroups:[mesh.edgeGroups[0],{...mesh.edgeGroups[1],start:3}]},meta).groups.length,0);
assert.equal(nativeEdges(mesh,[...meta,meta[0]]).groups.length,0);
assert.equal(currentEdge({...good.groups[0],key:'a'},'b',good.groups),null);
assert.equal(nativeEdges(mesh,meta.slice(0,1)).groups.length,0);
for(const raw of ['[[0,0],[4,4],[0,4],[4,0]]','[[0,0],[4,0],[4,0],[0,4]]','[[0,0],[1e309,0],[0,4]]','[[0,0],[4,0],[2,0],[2,3],[0,3]]'])assert.throws(()=>polygonProfile(raw));
for(let i=1;i<=12;i++){const points=[[0,0],[i+3,0],[i+3,2],[2,2],[2,5],[0,5]],area=2*(i+3)+6;assert.equal(polygonProfile(JSON.stringify(points)).area,area);assert.equal(polygonProfile(JSON.stringify(points.slice().reverse())).area,area);}
console.log('PASS native edge and polygon reference checks');
