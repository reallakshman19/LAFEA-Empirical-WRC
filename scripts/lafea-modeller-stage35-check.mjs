import assert from 'node:assert/strict';
import {auditSolidMesh} from '../src/app/modeller/solid-mesh-audit.js';
// Hand-calculated unit tetrahedron, actual mathematical connectivity oracle.
const mesh={bodyId:'body',meshSizeMm:1,referenceVolumeMm3:1/6,nodes:[[1,0,0,0],[2,1,0,0],[3,0,1,0],[4,0,0,1],[5,1,1,1]],tetrahedra:[[1,2,3,4]],boundaryTriangles:[[1,2,3],[1,2,4],[1,3,4],[2,3,4]],regions:[{id:'pressure',target:'body',state:'mapped',referenceAreaMm2:.5,triangles:[[1,2,3]]}]};
const tol={volumeRelativeTolerance:1e-6,areaRelativeTolerance:1e-6};
const run=m=>auditSolidMesh(m,tol);
const r=run(mesh);assert.equal(r.volumeMm3,1/6);assert.equal(r.minJacobian,1);assert.equal(r.boundaryTriangles,4);assert.equal(r.regions[0].areaMm2,.5);
assert.throws(()=>run({...mesh,tetrahedra:[[1,3,2,4]]}),/Inverted/);
assert.throws(()=>run({...mesh,boundaryTriangles:[[1,2,3],[1,2,4],[1,3,4],[1,2,5]]}),/exterior/);
assert.throws(()=>run({...mesh,boundaryTriangles:mesh.boundaryTriangles.slice(0,3)}),/Incomplete/);
assert.throws(()=>run({...mesh,tetrahedra:[[1,2,3,4],[1,2,3,4]]}),/Duplicate tetrahedron/);
assert.throws(()=>run({...mesh,referenceVolumeMm3:1}),/volume differs/);
assert.throws(()=>run({...mesh,regions:[{...mesh.regions[0],target:'foreign'}]}),/ownership/);
assert.throws(()=>run({...mesh,regions:[{...mesh.regions[0],triangles:[[1,2,5]]}]}),/body boundary/);
assert.throws(()=>run({...mesh,regions:[{...mesh.regions[0],referenceAreaMm2:1}]}),/area differs/);
assert.throws(()=>run({...mesh,tetrahedra:[[1,2,3,9]]}),/connectivity/);
assert.throws(()=>run({...mesh,nodes:[...mesh.nodes,mesh.nodes[0]]}),/duplicate mesh node/);
assert.equal(run({...mesh,regions:[{...mesh.regions[0],state:'unresolved',reason:'Ambiguous'}]}).regions[0].state,'unresolved');
for(let i=1;i<=24;i++){
 const scale=i/4,scaled={...mesh,nodes:mesh.nodes.map(([id,...p])=>[id,...p.map(x=>x*scale)]),referenceVolumeMm3:scale**3/6,regions:[{...mesh.regions[0],referenceAreaMm2:scale**2/2}]};
 const result=run(scaled);assert.ok(Math.abs(result.volumeMm3-scaled.referenceVolumeMm3)<1e-9);assert.ok(Math.abs(result.regions[0].areaMm2-scaled.regions[0].referenceAreaMm2)<1e-9);
}
console.log('Solid mesh audit: hand tetrahedron, 24 scales, explicit ownership and failure cases passed');
