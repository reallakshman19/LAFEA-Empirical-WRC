/**
 * Modelling tool spec, core step C0: the falsifier harness checks itself (scripts/lib/falsify.mjs,
 * mutate-register.mjs, mutate-hooks.mjs, work-packages.mjs), on toy fixtures in scripts/lib/fixtures/falsify-toy/.
 *
 * Checks (criteria C0-AC1 … C0-AC6 in docs/modelling-tool/work-packages.json):
 *  1. C0-AC1: a mutation that breaks what a check guards is "killed", for a check that runs the module and for
 *     one that reads it as text; a find written with CRLF applies to the same text.
 *  2. C0-AC2: a find that is missing, or occurs twice, is "stale", on disk and while the check loads the file.
 *  3. C0-AC3: a mutation the check does not notice "survived"; one that only breaks the syntax "crashed";
 *     runFalsifiers fails unless every falsifier is killed.
 *  4. C0-AC4: coverage: a falsifiable criterion with no falsifier, a missing falsifier file, or a file that
 *     falsifies another check is reported; planned packages are not checked yet.
 *  5. C0-AC5: scope: a file outside a package's allow list, or inside a deny list, is reported; globs.
 *  6. C0-AC6: nothing on disk changes during the runs.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { falsify, isMain, occurrences, runFalsifiers } from './lib/falsify.mjs';
import { coverageProblems, falsifierFileOf, globToRegExp, scopeProblems } from './lib/work-packages.mjs';

const DIR = 'scripts/lib/fixtures/falsify-toy';
const TOY = `${DIR}/toy.js`;
const RUNS = `${DIR}/toy-check.mjs`;
const READS = `${DIR}/toy-static-check.mjs`;
const hashOf = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const gitStatus = () => {
  try { return execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }); } catch { return 'no git'; }
};
const before = { toy: hashOf(TOY), git: gitStatus() };
const m = (find, replace, file = TOY) => ({ file, find, replace });

// 1. Killed.
assert.equal(falsify(RUNS, [m('return a + b;', 'return a - b;')]).outcome, 'killed', 'a broken add is caught by the check that runs it');
assert.equal(falsify(READS, [m('return a + b;', 'return a * b;')]).outcome, 'killed', 'and by the check that reads it');
assert.equal(falsify(READS, [m('export const ALSO = 1;', 'export const ALSO = document;')]).outcome, 'killed', 'a DOM use is caught by the text check');
assert.equal(falsify(RUNS, [m('export function twice(a) {\r\n  return a * 2;', 'export function twice(a) {\n  return a * 3;')]).outcome, 'killed', 'a CRLF find applies');

// 2. Stale.
assert.equal(occurrences(m('return a / b;', '')), 0);
assert.equal(falsify(RUNS, [m('return a / b;', 'x')]).outcome, 'stale', 'a missing find is stale');
assert.equal(occurrences(m('= 1;', '')), 2);
const twice = falsify(RUNS, [m('= 1;', '= 2;')]);
assert.equal(twice.outcome, 'stale', 'a find that occurs twice is stale');
assert.match(twice.detail, /occurs 2 times in .*toy\.js, not once/u, 'found on disk, before the check runs');
assert.doesNotMatch(twice.detail, /STALE FALSIFIER/u, 'not left to the run');
assert.equal(falsify(RUNS, [m('return a + b;', 'x')], {}).outcome !== 'survived', true);
// Two mutations where the first removes the second's text: each is once on disk, so only the run can tell.
const chained = [m('return a + b;', 'return a - b;'), m('return a + b;', 'return a + b + 0;')];
assert.equal(falsify(RUNS, chained).outcome, 'stale', 'stale while the module loads');
assert.equal(falsify(READS, chained).outcome, 'stale', 'stale while the file is read');
assert.equal(falsify(RUNS, [m('x', 'y', `${DIR}/no-such-file.js`)]).outcome, 'stale', 'a missing file is stale');

// 3. Survived, crashed, and the runner.
assert.equal(falsify(RUNS, [m('export const UNCHECKED = 1;', 'export const UNCHECKED = 2;')]).outcome, 'survived', 'an unchecked change survives');
assert.equal(falsify(RUNS, [m('return a + b;', 'return a +;')]).outcome, 'crashed', 'a syntax error proves nothing');
const log = console.log;
console.log = () => {};
const good = runFalsifiers(RUNS, [{ name: 'minus', covers: 'X-1', mutations: [m('return a + b;', 'return a - b;')] }]);
const bad = runFalsifiers(RUNS, [
  { name: 'minus', mutations: [m('return a + b;', 'return a - b;')] },
  { name: 'unchecked', mutations: [m('export const UNCHECKED = 1;', 'export const UNCHECKED = 2;')] },
]);
console.log = log;
assert.deepEqual(good, []);
assert.deepEqual(bad, ['unchecked: survived'], 'the runner fails on a survivor');
assert.equal(process.exitCode, 1);
process.exitCode = 0;
assert.equal(isMain('file:///not/this/script.mjs'), false);

// 4. Coverage.
assert.equal(falsifierFileOf('scripts/wrc-x-check.mjs'), 'scripts/wrc-x-falsifiers.mjs');
assert.equal(falsifierFileOf('scripts/wrc-x-source-guard.mjs'), 'scripts/wrc-x-source-guard-falsifiers.mjs');
const pkg = (over = {}) => ({ id: 'P', status: 'built', checks: ['scripts/wrc-x-check.mjs'], criteria: [{ id: 'P-1', falsifiable: true }, { id: 'P-2', falsifiable: false }], ...over });
const ok = { 'scripts/wrc-x-falsifiers.mjs': { CHECK: 'scripts/wrc-x-check.mjs', FALSIFIERS: [{ name: 'a', covers: ['P-1'] }] } };
assert.deepEqual(coverageProblems({ packages: [pkg()] }, ok), []);
assert.match(coverageProblems({ packages: [pkg()] }, { 'scripts/wrc-x-falsifiers.mjs': { CHECK: 'scripts/wrc-x-check.mjs', FALSIFIERS: [{ name: 'a', covers: [] }] } })[0], /P-1 has no falsifier/u);
assert.match(coverageProblems({ packages: [pkg()] }, {})[0], /has no falsifier file/u);
assert.match(coverageProblems({ packages: [pkg()] }, { 'scripts/wrc-x-falsifiers.mjs': { CHECK: 'scripts/other-check.mjs', FALSIFIERS: [{ covers: 'P-1' }] } })[0], /falsifies scripts\/other-check\.mjs/u);
assert.deepEqual(coverageProblems({ packages: [pkg({ status: 'planned' })] }, {}), [], 'a planned package is not checked yet');

// 5. Scope.
assert.ok(globToRegExp('src/app/sketch/**').test('src/app/sketch/a/b.js'));
assert.ok(globToRegExp('scripts/lafea-plate-sketch-*.mjs').test('scripts/lafea-plate-sketch-check.mjs'));
assert.ok(!globToRegExp('src/*.js').test('src/a/b.js'));
const card = { id: 'K3', allow: ['src/app/lafea/plate-sketch.js', 'e2e/lafea-plate-sketch.spec.js'], deny: ['src/core/**'] };
const common = { allow: ['docs/**', 'README.md'], deny: ['docs/modelling-tool/work-packages.json'] };
assert.deepEqual(scopeProblems(['src/app/lafea/plate-sketch.js', 'docs/HANDOVER.md'], card, common), []);
assert.match(scopeProblems(['src/app/wrc/wrc-panel.js'], card, common)[0], /not in K3's allow list/u);
assert.match(scopeProblems(['src/core/x.js'], { ...card, allow: ['src/**'] }, common)[0], /denied to K3/u);
assert.match(scopeProblems(['docs/modelling-tool/work-packages.json'], card, common)[0], /denied/u, 'a package cannot change its own card');
assert.deepEqual(scopeProblems(['docs\\HANDOVER.md'], card, common), [], 'Windows separators');

// 6. Nothing on disk changed.
assert.equal(hashOf(TOY), before.toy, 'the toy module is unchanged on disk');
assert.equal(gitStatus(), before.git, 'git status is the same before and after');

console.log('wrc falsify harness: killed, stale (on disk and while loading or reading), survived and crashed are told apart; the runner fails on any but killed; coverage and scope problems are reported; nothing on disk changes. PASS');
