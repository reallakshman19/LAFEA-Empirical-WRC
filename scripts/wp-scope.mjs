/**
 * Modelling tool spec, core step C0: the files a work package's branch changed, against its card.
 *
 * Usage: node scripts/wp-scope.mjs <package id> [--base main]
 * Lists every changed file (git diff --name-only <base>...HEAD) outside the package's allow list (and the common
 * one) or inside a deny list, and exits 1 if there is any. Not a -check script, so check:all does not run it: a
 * reviewer runs it on every work-package PR, and the agent runs it before committing.
 */
import { execFileSync } from 'node:child_process';
import { loadPackages, scopeProblems } from './lib/work-packages.mjs';

const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith('--'));
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'main';
const data = loadPackages();
const pkg = data.packages.find((p) => p.id === id);
if (!pkg) {
  console.error(`Unknown package "${id}". Known: ${data.packages.map((p) => p.id).join(', ')}`);
  process.exit(2);
}
const changed = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' }).split('\n').filter(Boolean);
const problems = scopeProblems(changed, pkg, data.common);
for (const p of problems) console.log(`  OUT OF SCOPE  ${p}`);
console.log(`wp-scope ${pkg.id}: ${changed.length} changed files, ${problems.length} out of scope. ${problems.length ? 'FAIL' : 'PASS'}`);
process.exitCode = problems.length ? 1 : 0;
