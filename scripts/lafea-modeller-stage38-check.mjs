import assert from 'node:assert/strict';
import {reviewMeshHandoff} from '../src/app/modeller/mesh-handoff.js';
const tetra={bodyId:'body',meshSizeMm:1,referenceVolumeMm3:1/6,nodes:[[1,0,0,0],[2,1,0,0],[3,0,1,0],[4,0,0,1]],tetrahedra:[[1,2,3,4]],boundaryTriangles:[[1,2,3],[1,2,4],[1,3,4],[2,3,4]],regions:[{id:'face',target:'body',root:'root',role:'outer',state:'mapped',referenceAreaMm2:.5,triangles:[[1,2,3]]}]};
const source={revision:7,sourceBinding:'exact source A',bodies:[{id:'body',volumeMm3:1/6}],regions:[{id:'face',target:'body',root:'root',role:'outer',state:'mapped',nativeAreaMm2:.5}]};
const bundle={schema:'local-stress-mesh-handoff/1',sourceRevision:7,sourceBinding:'exact source A',units:{length:'mm'},bodyIds:['body'],meshes:[tetra]};
const tolerance={volumeRelativeTolerance:1e-6,areaRelativeTolerance:1e-6,referenceRelativeTolerance:1e-6};
const run=(b=bundle,s=source)=>reviewMeshHandoff(b,s,tolerance);
assert.equal(run().results[0].bound,true);assert.equal(run().results[0].state,'audited');assert.equal(run().solverReady,false);
assert.equal(run({...bundle,sourceBinding:'different source'}).currentSource,false);
assert.equal(run({...bundle,sourceRevision:6}).currentSource,false);
assert.equal(run(bundle,{...source,bodies:[{id:'body',volumeMm3:1}]}).results[0].bound,false);
assert.equal(run({...bundle,meshes:[{...tetra,regions:[{...tetra.regions[0],root:'foreign'}]}]}).results[0].bound,false);
assert.equal(run({...bundle,meshes:[{...tetra,regions:[]}]}).results[0].bound,false);
assert.ok(run({...bundle,meshes:[]}).warnings.some(w=>w.includes('body: mesh unavailable')));
assert.equal(run({...bundle,meshes:[]}).materialIntersection.state,'unavailable');
assert.throws(()=>run({...bundle,bodyIds:['body','body']}),/Ambiguous/);
assert.throws(()=>run({...bundle,meshes:[{...tetra,bodyId:'foreign'}]}),/foreign/);
assert.equal(run({...bundle,meshes:[{...tetra,tetrahedra:[[1,3,2,4]]}]}).results[0].state,'invalid');
for(let i=0;i<100;i++){
 const current={...source,revision:i,sourceBinding:'source '+i},b={...bundle,sourceRevision:i,sourceBinding:current.sourceBinding};
 assert.equal(run(b,current).results[0].bound,true);
 assert.equal(run(b,{...current,sourceBinding:'different '+i}).results[0].bound,false);
}
console.log('Mesh handoff: exact source, physical ownership, analytic TET4, 100 source transitions and advisory failure cases passed');
