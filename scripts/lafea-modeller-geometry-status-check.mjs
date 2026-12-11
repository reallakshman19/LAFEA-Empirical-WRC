/**
 * Plain words for geometry that failed to build (src/app/modeller/geometry-status.js):
 *  1. OpenCascade's bare-number exceptions become a sentence with the number kept; other errors pass through.
 *  2. upstreamIds / failedUpstream find every feature a result is built from, in document order.
 *  3. The WRC note names the failed features and says the result uses the entered sizes.
 */
import assert from 'node:assert/strict';
import { failedUpstream, geometryFailedNote, kernelErrorText, upstreamIds } from '../src/app/modeller/geometry-status.js';

assert.equal(kernelErrorText(9305456), 'OpenCascade could not build this shape (internal error 9305456). Try another size or position.');
assert.equal(kernelErrorText('9305456'), kernelErrorText(9305456));
assert.equal(kernelErrorText(new Error('Kernel returned empty tessellation')), 'Kernel returned empty tessellation');
assert.equal(kernelErrorText('Boolean volume outside operand bounds'), 'Boolean volume outside operand bounds');

const f = (id, inputs = []) => ({ id, op: 'x', params: {}, inputs });
const features = [f('section'), f('path'), f('pipe', ['section', 'path']), f('body'), f('placed', ['body', 'pipe']),
  f('trim', ['placed', 'pipe']), f('weld', ['trim', 'pipe']), f('load', ['weld']), f('screen', ['load']), f('other')];
assert.deepEqual([...upstreamIds(features, 'screen')].sort(), ['body', 'load', 'path', 'pipe', 'placed', 'screen', 'section', 'trim', 'weld']);
assert.deepEqual([...upstreamIds(features, 'missing')], []);
assert.deepEqual(failedUpstream(features, 'screen', new Set(['trim', 'other'])), ['trim']);
assert.deepEqual(failedUpstream(features, 'screen', new Set(['weld', 'pipe'])), ['pipe', 'weld']);
assert.deepEqual(failedUpstream(features, 'screen', new Set()), []);
assert.equal(geometryFailedNote(['trim']), 'Geometry failed (trim): this WRC result uses the entered sizes, not a built model. ');
console.log('lafea-modeller-geometry-status-check: PASS (kernel messages, upstream failures, WRC note)');
