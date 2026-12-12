import assert from 'node:assert/strict';
import {solidMeshCommand} from '../src/app/modeller/mesh-handoff-plan.js';
const packet={schema:'local-stress-mesh-preparation/1',units:{length:'mm'},idealization:'solid',meshSizeMm:8,
 bodies:[{state:'exported'}],localSizing:[{sizeMm:4}]};
const options={extraSizes:'6 4',distanceTolerance:'.001',measureTolerance:'.0001'};
assert.deepEqual(solidMeshCommand(packet,options).localSizes,[4,3,2]);
assert.ok(solidMeshCommand(packet,options).text.endsWith('--local-size-ratio 0.5'));
assert.deepEqual(solidMeshCommand(packet,options).returns.map(r=>[r.sizeMm,r.folder,r.args.at(-1)]),
 [[8,'mesh-return-density-00','0'],[6,'mesh-return-density-01','1'],[4,'mesh-return-density-02','2']]);
assert.ok(!solidMeshCommand(packet,{...options,extraSizes:''}).args.includes('--local-size-ratio'));
assert.throws(()=>solidMeshCommand(packet,{...options,extraSizes:'8'}),/distinct/);
assert.throws(()=>solidMeshCommand(packet,{...options,distanceTolerance:''}),/tolerances/);
assert.throws(()=>solidMeshCommand({...packet,idealization:'shell'},options),/solid Gmsh command/);
assert.throws(()=>solidMeshCommand({...packet,localSizing:[{sizeMm:9}]},options),/smaller/);
console.log('MP8: packet scope, exact local sweep, and invalid or missing inputs passed.');
