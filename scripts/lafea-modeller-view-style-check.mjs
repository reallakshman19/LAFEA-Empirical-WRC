import assert from 'node:assert/strict';
import {BODY_COLOURS,bodyColours,snapshotName} from '../src/app/modeller/view-style.js';
assert.equal(new Set(BODY_COLOURS).size,8);
assert.equal(bodyColours(['a','b','c']).get('a'),0x7baac9);
assert.equal(bodyColours(['a','b','c']).get('c'),0x9ccc8a);
assert.deepEqual([...bodyColours(['a','b','b','c'])],[...bodyColours(['a','b','c'])]);
assert.equal(snapshotName(3),'local-stress-model-r3.png');
assert.throws(()=>snapshotName(-1));
console.log('MP2: ordered eight-colour palette and revision-named PNG verified.');
