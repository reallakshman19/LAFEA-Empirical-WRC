/**
 * The gate can fail: each way it must, tried without CalculiX (a few seconds). node tools/calculix/self-test.mjs
 * Also: the committed record agrees with judge.mjs and with recorded-misses.json, and the results page draws it.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageHtml } from '../../public/calculix/page.js';
import { parseFlange } from './cases/flange.mjs';
import { judge } from './judge.mjs';
import { CASES, solidOf } from './run.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (file) => JSON.parse(readFileSync(join(HERE, file), 'utf8'));
const row = (app, calculix, whole) => ({ id: 'q', app, calculix, whole });

const tests = {
  'inside 3 % passes, outside fails': () => {
    assert.equal(judge(row(102.9, 100)).gate, 'ok'); assert.equal(judge(row(103.1, 100)).gate, 'fail'); assert.equal(judge(row(96.9, 100)).gate, 'fail');
  },
  'a sign error fails': () => assert.equal(judge(row(-100, 100)).gate, 'fail'),
  'a missing number, or a CalculiX zero, fails': () => {
    assert.equal(judge(row(null, 100)).gate, 'fail'); assert.equal(judge(row(100, undefined)).gate, 'fail'); assert.equal(judge(row(1, 0)).gate, 'fail');
  },
  'a count must be equal': () => { assert.equal(judge(row(8, 8, true)).gate, 'ok'); assert.equal(judge(row(101, 100, true)).gate, 'fail'); },
  'a recorded miss stays a MISS, holds within 1 point, fails when it moves or passes': () => {
    const known = { q: -0.1 };
    assert.deepEqual([judge(row(90, 100), known).mark, judge(row(90, 100), known).gate], ['MISS', 'ok']);
    assert.equal(judge(row(88.5, 100), known).gate, 'fail'); assert.equal(judge(row(92, 100), known).gate, 'fail'); assert.equal(judge(row(99, 100), known).gate, 'fail');
  },
  'the solid model judges where it has the quantity, and the shells are still watched': () => {
    const at = (app, calculix, solid) => ({ id: 'q', app, calculix, solid });
    assert.deepEqual([judge(at(101, 110, 100), {}, { q: 101 / 110 - 1 }).mark, judge(at(101, 110, 100), {}, { q: 101 / 110 - 1 }).gate], ['PASS', 'ok']);
    assert.equal(judge(at(110, 110, 100), {}, { q: 0 }).gate, 'fail', 'as the shells, but not as the solid');
    assert.equal(judge(at(101, 112, 100), {}, { q: 101 / 110 - 1 }).gate, 'fail', 'the shells moved');
    assert.equal(judge(at(101, 110, 100), {}, {}).gate, 'fail', 'the shells\' difference is not recorded');
    assert.equal(judge(at(101, 100, null), {}, { q: 0.01 }).gate, 'fail', 'a solid without a number');
    assert.equal(judge(at(101, null, 100), {}, { q: 0.01 }).gate, 'fail', 'CalculiX without a number');
  },
  'no CalculiX: the run fails, it does not skip': () => {
    const out = mkdtempSync(join(tmpdir(), 'ccx-self-'));
    const run = spawnSync(process.execPath, [join(HERE, 'run.mjs'), '--case', 'skirt-t1', '--out', out], { encoding: 'utf8', env: { ...process.env, CCX: 'no-such-calculix' } });
    rmSync(out, { recursive: true });
    assert.equal(run.status, 1); assert.match(run.stderr, /not installed/);
  },
  'a flange run with no tables gives no numbers': () => assert.deepEqual(parseFlange('NOT_RUN  CalculiX executable is not available'), { app: {}, calculix: {} }),
  'the committed record holds together': () => {
    const results = read('../../public/calculix/results.json'); const { misses, shells } = read('recorded-misses.json'); const solids = read('../../public/calculix/solid.json').rows;
    assert.deepEqual(results.cases.map((c) => c.id), CASES);
    const missed = {};
    for (const c of results.cases) for (const r of c.rows) {
      assert.deepEqual({ solid: r.solid }, { solid: undefined, ...solidOf(solids, c.id, r.id) }, `${c.id} ${r.id}: solid.json has another value`);
      const again = judge(r, misses[c.id], shells[c.id]);
      assert.equal(again.mark, r.mark, `${c.id} ${r.id}`); assert.equal(again.gate, 'ok', `${c.id} ${r.id}: ${again.why}`);
      assert.deepEqual([r.gate, r.why], [again.gate, again.why], `${c.id} ${r.id}: results.json is older than recorded-misses.json`);
      if (r.mark === 'MISS') (missed[c.id] ??= []).push(r.id);
    }
    assert.deepEqual(Object.entries(shells).flatMap(([k, v]) => Object.keys(v).map((id) => `${k} ${id}`)).sort(), solids.map((r) => `${r.case} ${r.id}`).sort(), 'the shells\' difference is recorded for each solid, and no more');
    assert.deepEqual(Object.fromEntries(Object.entries(misses).map(([k, v]) => [k, Object.keys(v)])), missed);
  },
  'the page shows every quantity, and no broken number': () => {
    const results = read('../../public/calculix/results.json');
    const solid = read('../../public/calculix/solid.json');
    const sizes = read('../../public/calculix/sizes.json');
    const html = pageHtml(results, read('../../public/calculix/convergence.json'), solid, sizes);
    assert.equal(html.match(/<td class="mark (PASS|MISS)">/g).length, results.cases.length + results.cases.flatMap((c) => c.rows).length);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/);
  },
  'the solid model\'s record: compared quantities only, settled, its thin-wall control holds': () => {
    const results = read('../../public/calculix/results.json'); const solid = read('../../public/calculix/solid.json');
    const ids = new Set(results.cases.flatMap((c) => c.rows.map((r) => `${c.id} ${r.id}`)));
    assert.equal(new Set(solid.rows.map((r) => `${r.case} ${r.id}`)).size, 28);
    for (const r of [...solid.rows, ...solid.control]) {
      assert.ok(ids.has(`${r.case ?? 'trunnion'} ${r.id}`), r.id); assert.ok(Number.isFinite(r.solid), r.id); assert.ok(Math.abs(r.finer) <= 0.03, r.id);
    }
    const bending = solid.control.filter((r) => /(inPlane|outOfPlane)$/.test(r.id));
    assert.equal(bending.length, 2); for (const r of bending) assert.ok(Math.abs(r.calculix / r.solid - 1) <= 0.01, r.id);
  },
  'the record by size: every size has both codes\' stresses, and the ones solved again are settled': () => {
    const { rows } = read('../../public/calculix/sizes.json');
    assert.equal(new Set(rows.map((r) => r.name)).size, rows.length);
    for (const family of ['trunnion', 'trunnion-weld', 'branch-weld', 'nozzle']) {
      const list = rows.filter((r) => r.family === family); assert.ok(list.length, family);
      assert.ok(list.some((r) => r.finer), `${family}: none solved again`);
      for (const r of list) {
        const loads = Object.keys(r.solid); assert.ok(loads.length >= 2, r.name);
        for (const app of r.leg ? [r.app.line, r.app.rigid] : [r.app]) for (const load of loads) assert.ok(r.solid[load] > 0 && (Number.isFinite(app[load]) || (app[load] === null && r.pad && r.size > 0.7 && load !== 'ML')), `${r.name} ${load}`);
        if (r.leg) for (const side of ['solid', 'main', 'rigid']) for (const load of loads) assert.ok(r.across?.[side]?.[load] > 0 || (side === 'main' && r.across.main[load] === null && r.pad && r.size > 0.7), `${r.name} ${side} ${load}, across the toe`);
        for (const v of Object.values(r.finer ?? {})) assert.ok(Math.abs(v) <= 0.03, r.name);
      }
    }
  },
};
let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try { await test(); console.log(`PASS  ${name}`); } catch (error) { failed += 1; console.log(`FAIL  ${name}\n      ${error.message}`); }
}
process.exit(failed ? 1 : 0);
