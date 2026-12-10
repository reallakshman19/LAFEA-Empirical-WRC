import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {auditSolidMesh} from '../src/app/modeller/solid-mesh-audit.js';
const [dir,packetFile,volumeTol,areaTol]=process.argv.slice(2);
if(!dir||!packetFile||!volumeTol||!areaTol)throw Error('Specify mesh output folder, source packet, and audit tolerances');
const packet=JSON.parse(await readFile(packetFile,'utf8')),manifest=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
assert.equal(manifest.sourceRevision,packet.revision);assert.equal(packet.bodies.length,30);assert.equal(packet.regions.length,26);assert.equal(packet.assemblies.length,24);
assert.equal(manifest.records.length,90);assert.equal(manifest.densityCount,3);
const hosts=new Set(packet.assemblies.map(a=>a.bodyIds[0]));assert.equal(hosts.size,6);
const counts=new Map(),results=[],errors=[];
for(const record of manifest.records){
  try{
    assert.equal(record.state,'meshed',record.reason);
    const body=packet.bodies.find(b=>b.id===record.bodyId);assert.ok(body);
    const key=record.bodyId+':'+record.densityIndex;assert.ok(!counts.has(key),'Duplicate mesh case');counts.set(key,1);
    const mesh=JSON.parse(await readFile(join(dir,record.mesh),'utf8'));
    assert.equal(mesh.bodyId,body.id);assert.equal(mesh.meshSizeMm,record.meshSizeMm);assert.equal(mesh.referenceVolumeMm3,body.volumeMm3);
    const regions=packet.regions.filter(r=>r.target===body.id);assert.deepEqual(mesh.regions.map(r=>r.id).sort(),regions.map(r=>r.id).sort());
    for(const region of mesh.regions){assert.equal(region.state,'mapped',region.reason);assert.equal(region.referenceAreaMm2,regions.find(r=>r.id===region.id).nativeAreaMm2);}
    const actual=auditSolidMesh(mesh,{volumeRelativeTolerance:Number(volumeTol),areaRelativeTolerance:hosts.has(body.id)?Number(volumeTol):Number(areaTol)});
    results.push(actual);console.log('native solid mesh '+JSON.stringify(actual));
  }catch(error){errors.push({...record,error:error.message});console.error('native solid mesh failure '+JSON.stringify(errors.at(-1)));}
}
await writeFile(join(dir,'audit.json'),JSON.stringify({results,errors},null,2));
assert.equal(errors.length,0);assert.equal(results.length,90);
assert.equal(results.reduce((n,r)=>n+r.regions.length,0),78);
for(const a of packet.assemblies)for(let i=0;i<3;i++)assert.ok(a.bodyIds.every(id=>counts.has(id+':'+i)),'Incomplete assembly density '+a.id+':'+i);
console.log('Native assembly combinations: 72, with independently meshed body domains; no shared weld connectivity inferred');
