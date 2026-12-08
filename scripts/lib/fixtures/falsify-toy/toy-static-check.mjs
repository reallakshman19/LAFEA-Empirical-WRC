// A toy source guard: it reads the toy module as text instead of running it.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('./toy.js', import.meta.url), 'utf8');
assert.match(src, /return a \+ b;/u, 'add adds');
assert.doesNotMatch(src, /\bdocument\b/u, 'no DOM');
console.log('toy static check PASS');
