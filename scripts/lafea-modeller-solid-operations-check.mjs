import assert from 'node:assert/strict';
import {createDocument,createEvaluator,transact} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {kernelPlan,visibleBodies,shapeCacheKey,booleanVolumeBounds} from '../src/app/modeller/solid-operations.js';
const f=(id,op,params={},inputs=[])=>({id,op,params,inputs});
const features=[
 f('trim','trim',{},['moved','host']),
 f('moved','translate',{dx:5,dy:-3,dz:2},['box']),
 f('host','solid-sphere',{radius:4}),
 f('box','solid-box',{x:10,y:20,z:30}),
 f('rot','rotate',{ax:0,ay:0,az:5,px:1,py:2,pz:3,angle:90},['moved']),
 f('cut','subtract',{},['rot','host']),
 f('tube-tool','solid-cylinder',{radius:2,length:5})
];
const engine=createEvaluator(operations),doc=createDocument(features,0);
const output=engine.evaluate(doc),v=output.values,plan=kernelPlan(doc,v);
assert.equal(output.diagnostics.size,0);
assert.equal(v.get('box').volume,6000);
assert.equal(v.get('moved').volume,6000);
assert.deepEqual(v.get('moved').params.vector,[5,-3,2]);
assert.deepEqual(v.get('rot').params.axis,[0,0,1]);
assert.deepEqual(v.get('rot').params.pivot,[1,2,3]);
assert.equal(v.get('rot').params.angle,90);
assert.equal(v.get('rot').volume,6000);
assert.equal(v.get('tube-tool').volume,20*Math.PI);
assert.equal(v.get('host').volume,4*Math.PI*64/3);
assert.equal('volume' in v.get('trim'),false);
assert.equal('volume' in v.get('cut'),false);
assert.deepEqual(plan.find(([id])=>id==='trim')[2],['moved','host']);
assert.deepEqual(plan.find(([id])=>id==='moved')[2],['box']);
assert.ok(plan.findIndex(([id])=>id==='box')<plan.findIndex(([id])=>id==='moved'));
assert.deepEqual([...visibleBodies(plan.filter(([id])=>['box','moved','host','trim'].includes(id)),false)].sort(),['host','trim']);
assert.equal(visibleBodies(plan,true).size,plan.length);
assert.equal(visibleBodies(plan,false).has('box'),false);
assert.equal(visibleBodies(plan,false).has('cut'),true);
assert.deepEqual(booleanVolumeBounds('union',[10,20]),[20,30]);
assert.deepEqual(booleanVolumeBounds('subtract',[10,20]),[0,10]);
assert.deepEqual(booleanVolumeBounds('trim',[20,10]),[10,20]);
assert.deepEqual(booleanVolumeBounds('intersect',[10,20]),[0,10]);
assert.notEqual(shapeCacheKey(v.get('trim'),[{generation:1},{generation:2}]),shapeCacheKey(v.get('trim'),[{generation:2},{generation:1}]));
assert.notEqual(shapeCacheKey(v.get('trim'),[{generation:1},{generation:2}]),shapeCacheKey(v.get('trim'),[{generation:1},{generation:3}]));
const revised=transact(doc,[{type:'put',feature:f('box','solid-box',{x:11,y:20,z:30})}]);
const changed=engine.evaluate(revised);
assert.equal(changed.computed,5);
assert.equal(changed.reused,2);
assert.equal(changed.values.get('rot').volume,6600);
assert.equal(changed.values.get('host'),v.get('host'));
const invalid=engine.evaluate(transact(revised,[{type:'put',feature:f('rot','rotate',{ax:0,ay:0,az:0,px:0,py:0,pz:0,angle:90},['moved'])}]));
assert.equal(invalid.values.has('rot'),false);
assert.equal(invalid.values.has('cut'),false);
assert.equal(invalid.values.has('trim'),true);
assert.throws(()=>operations['solid-box']({x:0,y:2,z:3},[]),/positive/);
assert.throws(()=>operations.translate({dx:1,dy:2,dz:3},[]),/requires/);
assert.throws(()=>operations.rotate({ax:0,ay:0,az:0},[v.get('box')]),/nonzero/);
assert.throws(()=>booleanVolumeBounds('union',[0,3]),/Invalid/);
console.log('LS02-A solid recipes passed');

// Host ownership must remain visible for the new curved pad construction too.
const padPlan=[['native',{kind:'sphere-shell'},[]],['positioned',{kind:'solid-recipe',op:'translate'},[]],['pad',{kind:'solid-recipe',op:'curved-pad'},['positioned','native']]];
assert.deepEqual([...visibleBodies(padPlan,false)].sort(),['native','pad']);
assert.equal(visibleBodies(padPlan,true).size,3);
