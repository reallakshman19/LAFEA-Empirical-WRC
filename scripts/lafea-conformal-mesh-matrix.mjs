import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {auditSolidMesh} from '../src/app/modeller/solid-mesh-audit.js';
import {auditSharedInterface} from '../src/app/modeller/shared-interface-audit.js';
const [dir,volumeTol,areaTol,coordTol]=process.argv.slice(2);
if(!dir||![volumeTol,areaTol,coordTol].every(v=>Number(v)>0))throw Error('Explicit audit inputs required');
const rows=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8')),results=[],errors=[];
for(const r of rows){
 try{
  assert.equal(r.state,'meshed',r.reason);
  const b=JSON.parse(await readFile(join(dir,r.file),'utf8'));
  assert.deepEqual(b.bodyIds,r.bodyIds);
  const start=performance.now(),audit=b.meshes.map(m=>auditSolidMesh(m,{volumeRelativeTolerance:Number(volumeTol),areaRelativeTolerance:Number(areaTol)}));
  const interfaceEvidence=auditSharedInterface(b,{areaRelativeTolerance:Number(areaTol),coordinateToleranceMm:Number(coordTol)});
  assert.ok(b.meshes.every(m=>m.regions.every(r=>r.state==='mapped')),'Unresolved post-fragment engineering region');
  const row={...r,audit,interfaceEvidence,auditMs:performance.now()-start};results.push(row);console.log('actual conformal mesh '+JSON.stringify(row));
 }catch(e){errors.push({...r,error:e.message});console.error('conformal mesh failure '+JSON.stringify(errors.at(-1)));}
}
await writeFile(join(dir,'audit.json'),JSON.stringify({results,errors},null,2));
assert.equal(rows.length,72);assert.equal(errors.length,0);assert.equal(results.length,72);
