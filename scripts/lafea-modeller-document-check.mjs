import assert from 'node:assert/strict';
import { createDocument, transact, restoreDocument, createHistory, createEvaluator } from '../src/app/modeller/document.js';
import { operations } from '../src/app/modeller/analytic-operations.js';

function suite(assert) {
  const f = (id, op, params, inputs = []) => ({id,op,params,inputs});
  const features = [
    f('pipe','sweep-annulus',{},['section','line']),
    f('elbow','sweep-annulus',{},['section','arc']),
    f('section','annulus',{outerRadius:100,thickness:10}),
    f('line','line-path',{length:500}),
    f('arc','arc-path',{radius:300,angle:90}),
    f('sphere','sphere-shell',{outerRadius:200,thickness:10})
  ];
  const doc = createDocument(features, 0);
  const engine = createEvaluator(operations);
  const first = engine.evaluate(doc);
  assert.equal(first.computed,6);
  assert.equal(first.diagnostics.size,0);
  const close = (a,b) => assert.ok(Math.abs(a-b) <= Math.abs(b)*1e-12, `expected ${b}, got ${a}`);
  close(first.values.get('pipe').volume, Math.PI*(100**2-90**2)*500);
  close(first.values.get('elbow').volume, Math.PI*(100**2-90**2)*300*Math.PI/2);
  close(first.values.get('sphere').volume,4*Math.PI/3*(200**3-190**3));
  const changed = transact(doc,[{type:'put',feature:f('section','annulus',{outerRadius:100,thickness:12})}]);
  const second = engine.evaluate(changed);
  assert.equal(second.computed,3);
  assert.equal(second.reused,3);
  close(second.values.get('pipe').volume,Math.PI*(100**2-88**2)*500);
  assert.equal(JSON.stringify([...second.values]),JSON.stringify([...createEvaluator(operations).evaluate(changed).values]));
  const bad = transact(changed,[{type:'put',feature:f('section','annulus',{outerRadius:100,thickness:120})}]);
  const failed = engine.evaluate(bad);
  assert.equal(failed.values.has('pipe'),false);
  assert.equal(failed.values.has('elbow'),false);
  assert.equal(failed.values.has('sphere'),true);
  assert.equal(failed.diagnostics.size,3);
  assert.throws(()=>createDocument([f('x','line-path',{},['y']),f('y','line-path',{},['x'])],0),/Circular/);
  assert.throws(()=>transact(doc,[{type:'remove',id:'section'}]),/Missing dependency/);
  assert.equal(doc.features.length,6);
  const history = createHistory(doc,2);
  history.apply([{type:'put',feature:f('line','line-path',{length:600})}]);
  assert.equal(history.undo().features.find(x=>x.id==='line').params.length,500);
  assert.equal(history.redo().features.find(x=>x.id==='line').params.length,600);
  history.undo();
  history.apply([{type:'put',feature:f('line','line-path',{length:700})}]);
  assert.equal(history.redo().features.find(x=>x.id==='line').params.length,700);
  const reopened=restoreDocument(JSON.stringify(history.current()));
  assert.equal(JSON.stringify(reopened),JSON.stringify(history.current()));
  assert.ok(Object.isFrozen(reopened.features[0].params));
  const many=Array.from({length:10000},(_,i)=>f(`x${i}`,'line-path',{length:i+1}));
  const large=createEvaluator(operations), largeDoc=createDocument(many,0);
  assert.equal(large.evaluate(largeDoc).computed,10000);
  const edited=transact(largeDoc,[{type:'put',feature:f('x0','line-path',{length:2})}]);
  assert.equal(large.evaluate(edited).computed,1);
}
suite(assert);
console.log('LS01 feature document: independent volumes, invalid geometry, dependency invalidation, history and 10000-feature graph passed.');
