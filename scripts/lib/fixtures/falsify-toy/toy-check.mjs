// A toy check: it runs the toy module.
import assert from 'node:assert/strict';
import { add, twice } from './toy.js';

assert.equal(add(2, 3), 5);
assert.equal(twice(4), 8);
console.log('toy check PASS');
