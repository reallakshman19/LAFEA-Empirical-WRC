/**
 * Modelling tool spec, core step C0: every work package that is built has a falsifier for each falsifiable
 * criterion (docs/modelling-tool/work-packages.json, docs/SHARED-DRAWING-PLAN.md section 6).
 *
 * Checks:
 *  1. The card file is well formed: unique package ids; criterion ids start with their package id and are
 *     unique; dependencies exist; status and effort are known values; every check name holds wrc or lafea (or
 *     check:all skips it); a work package cannot change the card file (common deny).
 *  2. For every package that is not only planned: each check has its falsifier file, that file falsifies that
 *     check, and every falsifiable criterion is covered by at least one falsifier (C0-AC4).
 *  3. Every built check and falsifier file exists, and the falsifier files are run by check:all (their names
 *     end in -falsifiers.mjs and hold wrc or lafea).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { coverageProblems, falsifierFileOf, loadPackages, PACKAGES_FILE } from './lib/work-packages.mjs';

const data = loadPackages();
const ids = data.packages.map((p) => p.id);
assert.equal(new Set(ids).size, ids.length, 'package ids are unique');
const criteria = data.packages.flatMap((p) => (p.criteria ?? []).map((c) => ({ pkg: p.id, ...c })));
assert.equal(new Set(criteria.map((c) => c.id)).size, criteria.length, 'criterion ids are unique');
for (const c of criteria) assert.ok(c.id.startsWith(`${c.pkg}-AC`), `${c.id} belongs to ${c.pkg}`);
for (const c of criteria) assert.equal(typeof c.falsifiable, 'boolean', `${c.id} says whether it is falsifiable`);
for (const p of data.packages) {
  assert.ok(['planned', 'built', 'done'].includes(p.status), `${p.id}: status`);
  assert.ok(['LOW', 'LOW-MEDIUM', 'MEDIUM', 'HIGH'].includes(p.effort), `${p.id}: effort`);
  for (const d of p.dependsOn ?? []) assert.ok(ids.includes(d), `${p.id}: depends on a known package (${d})`);
  for (const check of p.checks ?? []) assert.match(check, /^scripts\/(?:wrc|lafea)-[\w-]+\.mjs$/u, `${p.id}: ${check} is picked up by check:all`);
  assert.ok((p.criteria ?? []).length > 0, `${p.id}: has criteria`);
}
assert.ok(data.common.deny.includes(PACKAGES_FILE), 'a work package cannot change its own card');

const falsifiers = {};
for (const p of data.packages.filter((x) => x.status !== 'planned')) {
  for (const check of p.checks ?? []) {
    assert.ok(fs.existsSync(check), `${p.id}: ${check} exists`);
    const file = falsifierFileOf(check);
    assert.match(file, /^scripts\/(?:wrc|lafea)-[\w-]+-falsifiers\.mjs$/u, `${file} is picked up by check:all`);
    falsifiers[file] = fs.existsSync(file) ? await import(pathToFileURL(file).href) : null;
  }
}
const problems = coverageProblems(data, falsifiers);
assert.deepEqual(problems, [], `falsifier coverage:\n${problems.join('\n')}`);

const built = data.packages.filter((p) => p.status !== 'planned');
const covered = built.flatMap((p) => p.criteria).filter((c) => c.falsifiable).length;
console.log(`wrc sketch falsifier coverage: ${data.packages.length} packages, ${criteria.length} criteria; ${built.length} built, their ${covered} falsifiable criteria each covered by a falsifier. PASS`);
