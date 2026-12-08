/**
 * Shared drawing step K2: the undo stack (src/app/sketch/history.js).
 *
 * Checks:
 *  1. Nothing to undo or redo at first.
 *  2. Undo and redo walk the steps back and forth; a new step drops what could be redone.
 *  3. A snapshot that is the present one is no step (selecting, redrawing).
 *  4. Steps one after another with the same key are one step (typing in a box); seal() ends the run, as
 *     leaving the box does; a different key is a step of its own; an undo ends the run too.
 *  5. A run that ends where it started is no step (a drag put back, a box retyped as it was).
 *  6. replace() changes the present without a step (the model as it reads back after an undo).
 *  7. At most `limit` steps are kept, the oldest dropped first.
 *  8. The stack never reads a snapshot: any string works, so each side keeps its own model.
 */
import assert from 'node:assert/strict';
import { createHistory } from '../src/app/sketch/history.js';

// 1.
{
  const h = createHistory('a');
  assert.equal(h.canUndo, false);
  assert.equal(h.canRedo, false);
  assert.equal(h.undo(), null);
  assert.equal(h.redo(), null);
  assert.equal(h.present, 'a');
}

// 2.
{
  const h = createHistory('a');
  assert.equal(h.record('b'), true);
  h.record('c');
  assert.deepEqual(h.size, { undo: 2, redo: 0 });
  assert.equal(h.undo(), 'b');
  assert.equal(h.undo(), 'a');
  assert.equal(h.undo(), null, 'nothing before the first');
  assert.equal(h.redo(), 'b');
  assert.equal(h.redo(), 'c');
  assert.equal(h.redo(), null, 'nothing after the last');
  h.undo();
  h.record('d');
  assert.equal(h.canRedo, false, 'a new step drops what could be redone');
  assert.equal(h.undo(), 'b');
}

// 3.
{
  const h = createHistory('a');
  assert.equal(h.record('a'), false);
  assert.equal(h.record('a', 'k'), false);
  assert.equal(h.canUndo, false, 'no step for the same inputs');
}

// 4.
{
  const h = createHistory('1');
  h.record('12', 'od');
  h.record('120', 'od');
  h.record('1200', 'od');
  assert.deepEqual(h.size, { undo: 1, redo: 0 }, 'one run of typing is one step');
  h.seal();
  h.record('1250', 'od');
  assert.deepEqual(h.size, { undo: 2, redo: 0 }, 'after leaving the box, a new step');
  h.record('1250 t14', 't');
  assert.deepEqual(h.size, { undo: 3, redo: 0 }, 'another box is another step');
  assert.equal(h.undo(), '1250');
  h.record('1250 t15', 't');
  assert.deepEqual(h.size, { undo: 3, redo: 0 }, 'after an undo the same key starts a new step');
  assert.equal(h.undo(), '1250');
  assert.equal(h.undo(), '1200');
  assert.equal(h.undo(), '1');
  // A step with no key is never merged.
  const k = createHistory('x');
  k.record('y');
  k.record('z');
  assert.deepEqual(k.size, { undo: 2, redo: 0 });
}

// 5.
{
  const h = createHistory('start');
  h.record('moved a', 'drag');
  h.record('moved b', 'drag');
  assert.equal(h.record('start', 'drag'), true);
  assert.equal(h.canUndo, false, 'a drag put back leaves no step');
  assert.equal(h.present, 'start');
  h.record('moved c', 'drag');
  assert.deepEqual(h.size, { undo: 1, redo: 0 }, 'the next run is a new step');
}

// 6.
{
  const h = createHistory('a');
  h.record('b');
  h.undo();
  h.replace('a, as read back');
  assert.deepEqual(h.size, { undo: 0, redo: 1 }, 'replace keeps both stacks');
  assert.equal(h.record('a, as read back'), false, 'and the read-back is the present');
  assert.equal(h.redo(), 'b');
}

// 7.
{
  const h = createHistory('0', { limit: 3 });
  for (const s of ['1', '2', '3', '4', '5']) h.record(s);
  assert.deepEqual(h.size, { undo: 3, redo: 0 });
  assert.equal(h.undo(), '4');
  assert.equal(h.undo(), '3');
  assert.equal(h.undo(), '2');
  assert.equal(h.undo(), null, 'the oldest steps were dropped');
  assert.equal(createHistory('a').size.undo, 0);
}

// 8.
{
  const h = createHistory(JSON.stringify({ shell: { od: 1000 } }));
  h.record('not JSON at all');
  assert.equal(h.undo(), '{"shell":{"od":1000}}');
}

console.log('wrc sketch history: undo and redo walk the steps; same inputs are no step; a run of typing is one step until the box is left; a run back to the start is no step; the oldest steps go first. PASS');
