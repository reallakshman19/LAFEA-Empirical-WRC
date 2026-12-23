/**
 * Phase 7.4: the benchmark cards on the Status & roadmap tab (src/app/status/benchmarks.js) say no more than
 * their checks show.
 *
 * Checks:
 *  1. benchmarks.js imports nothing, so no frozen JSON enters the first-load bundle.
 *  2. Every card is complete; every frozen file it names exists; every check it names exists, is picked up by
 *     check:all (name pattern), is not in known-upstream-failures.json, and the card's "runs in CI" agrees.
 *  3. Every number on a card is re-derived:
 *     - CAESAR II: the calculator is run against the frozen CAESAR II table (worst point, governing point, γ);
 *       the 3% tolerance is the one in wrc-calculator-check.mjs.
 *     - γ = 5: Au from the frozen reference, and the calculator reproduces it.
 *     - PV Elite: from wrc-pvelite-wrc297-reference-check.mjs's own output (it runs in about a second).
 *     - The γ sweep: from wrc-gamma-sweep-check.mjs's own output (no FE solve) and the frozen JSON.
 *     - Lugs (FE, minutes to solve): the bands are the ones asserted in the two lug checks' source, and the
 *       values recorded in docs/AUDIT-AND-ROADMAP.md lie inside them.
 *     - "Measured once" figures: found where they were recorded (AUDIT-AND-ROADMAP.md, or the lug check's header).
 *  4. The numbers appear in the card text the page shows.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { BENCHMARKS, BENCHMARK_KINDS, BENCHMARK_NUMBERS as N } from '../src/app/status/benchmarks.js';
import { EXAMPLE_CASES, calculateWrc537 } from '../src/app/wrc/wrc-calc.js';

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const json = (path) => JSON.parse(read(path));
const exists = (path) => existsSync(new URL(path, ROOT));
let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const byId = (id) => BENCHMARKS.find((b) => b.id === id);
const cardText = (id) => {
  const b = byId(id);
  return [b.title, b.source, b.compared, ...b.result, b.tolerance, ...b.measuredOnce].join('\n');
};
const runCheck = (script) => {
  const out = spawnSync(process.execPath, [`scripts/${script}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(out.status, 0, `${script} failed:\n${out.stderr}`);
  return out.stdout;
};
const f2 = (x) => x.toFixed(2);
const inBand = (x, [lo, hi]) => x >= lo && x <= hi;

// 1. No imports in the card data
ok('benchmarks.js imports nothing (no frozen JSON in the first-load bundle)', () => {
  const source = read('src/app/status/benchmarks.js');
  assert.doesNotMatch(source, /^\s*import\b/mu);
  assert.doesNotMatch(source, /\bimport\s*\(/u);
  assert.doesNotMatch(source, /require\(/u);
});

// 2. Cards, files and checks
const runner = read('scripts/run-all-checks.mjs');
const PATTERN_SOURCE = String.raw`/(?:-check|-self-test|-source-guard|-falsifiers|-handcalc|-refreeze)\.mjs$/u`;
assert.ok(runner.includes(PATTERN_SOURCE), 'run-all-checks.mjs pattern changed: update this check');
const PATTERN = /(?:-check|-self-test|-source-guard|-falsifiers|-handcalc|-refreeze)\.mjs$/u;
const AREA = /lafea|emp1|wrc|shoe/iu;
const known = new Set(json('scripts/known-upstream-failures.json').scripts.map((s) => s.name));
const ci = read('.github/workflows/ci.yml');
assert.match(ci, /npm run check:all/u, 'CI runs check:all');

ok('six cards, each complete, with existing frozen files and checks that run in CI', () => {
  assert.deepEqual(BENCHMARKS.map((b) => b.id), ['caesar-nozzle', 'gamma5-hand', 'sphere-hand', 'pvelite-wrc297', 'gamma-sweep', 'lug-fe']);
  for (const b of BENCHMARKS) {
    for (const key of ['title', 'source', 'compared', 'tolerance']) assert.ok(b[key]?.length > 10, `${b.id}: ${key}`);
    assert.ok(b.result.length > 0, `${b.id}: result`);
    assert.equal(b.kindLabel, BENCHMARK_KINDS[b.kind], `${b.id}: kind`);
    assert.match(b.frozen, /^2026-\d{2}-\d{2}$/u, `${b.id}: frozen date`);
    for (const file of b.files) assert.ok(exists(file), `${b.id}: missing ${file}`);
    assert.ok(b.checks.length > 0, `${b.id}: checks`);
    for (const c of b.checks) {
      assert.ok(exists(`scripts/${c.script}`), `${b.id}: missing scripts/${c.script}`);
      const runsInCi = PATTERN.test(c.script) && AREA.test(c.script) && !known.has(c.script);
      assert.equal(runsInCi, true, `${b.id}: ${c.script} is not run by check:all`);
      assert.equal(c.inCi, runsInCi, `${b.id}: ${c.script} "runs in CI" is wrong`);
      assert.ok(c.what.length > 10, `${b.id}: ${c.script} has no description`);
    }
  }
  // Each frozen file is the one its check reads.
  for (const b of BENCHMARKS) {
    for (const file of b.files) {
      const name = file.split('/').pop();
      assert.ok(b.checks.some((c) => read(`scripts/${c.script}`).includes(name)), `${b.id}: no named check reads ${name}`);
    }
  }
});

// 3a. CAESAR II
ok(`CAESAR II: worst point ${N.caesar.worstPct.toFixed(1)}%, governing ${N.caesar.governing}, tolerance ${N.caesar.tolerancePct}%`, () => {
  const benchmark = json('validation/emp1/caux2017-wrc01f/caux-pp24-31-benchmark-v1.json');
  const expected = benchmark.datums.find((d) => d.quantityId === 'P29_SUS_STRESS_INTENSITY').value;
  assert.equal(expected.length, N.caesar.points);
  const r = calculateWrc537(EXAMPLE_CASES.CAESAR_GAMMA48);
  assert.equal(r.ok, true);
  assert.equal(f2(r.geometry.gamma), f2(N.caesar.gamma));
  const worst = Math.max(...r.rows.map((row, i) => Math.abs(row.stressIntensity * 1000 - expected[i]) / expected[i] * 100));
  assert.equal(worst.toFixed(1), N.caesar.worstPct.toFixed(1));
  assert.equal(benchmark.locations[expected.indexOf(Math.max(...expected))], N.caesar.governing);
  assert.equal(r.governing.location, N.caesar.governing);
  assert.ok(read('scripts/wrc-calculator-check.mjs').includes(`Math.abs(diff) <= ${N.caesar.tolerancePct}`), 'tolerance in wrc-calculator-check.mjs');
});

// 3b. γ = 5
ok(`γ = 5: Au = ${N.gamma5.au.toFixed(2)} MPa from the frozen reference, reproduced by the calculator to ${N.gamma5.matchTo}`, () => {
  const oracle = json('validation/emp1/wrc537-2013/gamma5-post-authority-physical-oracle-v1.json').semanticPayload;
  assert.equal(oracle.case.gamma, N.gamma5.gamma);
  const si = oracle.expected.stressIntensity;
  assert.equal(si.length, N.gamma5.points);
  assert.equal(si[0].toFixed(2), N.gamma5.au.toFixed(2));
  assert.equal(oracle.expected.locations[si.indexOf(Math.max(...si))], N.gamma5.governing);
  const r = calculateWrc537(EXAMPLE_CASES.GAMMA5_ORACLE);
  r.rows.forEach((row, i) => assert.ok(Math.abs(row.stressIntensity - si[i]) < Number(N.gamma5.matchTo)));
  assert.equal(r.governing.location, N.gamma5.governing);
  assert.ok(read('scripts/wrc-calculator-check.mjs').includes(`< ${N.gamma5.matchTo}`), 'tolerance in wrc-calculator-check.mjs');
  assert.ok(read('scripts/emp1-wrc-gamma5-post-authority-independent-refreeze.mjs').includes('gamma5-post-authority-physical-oracle-v1.json'));
});

// 3b2. Spheres and heads: the hand sheet's frozen values and the request, re-derived.
ok(`spheres: nozzle ${N.sphere.nozzle.toFixed(2)} and head ${N.sphere.head.toFixed(2)} MPa at ${N.sphere.governing}; ${N.sphere.requested} cases requested, none run`, () => {
  const s = N.sphere;
  const nozzle = calculateWrc537(EXAMPLE_CASES.SPHERE_NOZZLE);
  const head = calculateWrc537(EXAMPLE_CASES.HEAD_TRUNNION);
  assert.equal(nozzle.governing.stressIntensity.toFixed(2), s.nozzle.toFixed(2));
  assert.equal(head.governing.stressIntensity.toFixed(2), s.head.toFixed(2));
  assert.equal(nozzle.governing.location, s.governing);
  assert.equal(head.governing.location, s.governing);
  const sheet = read('scripts/wrc-sphere-check.mjs');
  assert.ok(sheet.includes(`close(row.stressIntensity, hand.si[i], ${s.matchTo}`), 'the hand sheet tolerance');
  assert.ok(sheet.includes('47.746652') && sheet.includes('151.739005'), 'the frozen hand-sheet values');
  const request = json('validation/emp1/sphere-benchmark-request/sphere-benchmark-cases-v1.json');
  assert.equal(request.cases.length, s.requested);
  assert.ok(request.cases.every((c) => !('outsideResult' in c)), 'no outside result yet: the card says requested');
  const between = request.cases.find((c) => c.caseId === 'S3').calculatorAtRequest;
  assert.equal(between.governing.stressIntensityMPa.toFixed(2), s.between.toFixed(2));
  assert.deepEqual(between.eachChartAloneMPa.map(f2), [s.spreadLow, s.spreadHigh].map(f2));
  assert.equal(request.cases[0].calculatorAtRequest.governing.stressIntensityMPa.toFixed(2), s.nozzle.toFixed(2));
  assert.ok(exists('docs/SPHERE-BENCHMARK-REQUEST.md'));
});

// 3c. PV Elite
ok('PV Elite: every number from the reference check\'s own output; FE / WRC 1.19 where it was recorded', () => {
  const out = runCheck('wrc-pvelite-wrc297-reference-check.mjs');
  const p = N.pvelite;
  assert.ok(out.includes(`${p.siPoints}/${p.siPoints} printed stress intensities reproduced`));
  for (const [where, gamma] of [['JUNCTION', p.gammaJunction], ['PAD_EDGE', p.gammaPadEdge]]) {
    const line = out.split('\n').find((l) => l.startsWith(`${where}: γ`));
    assert.ok(line, `${where} line`);
    assert.ok(line.includes(`γ ${f2(gamma)}`), line);
    assert.ok(line.includes(`signs agree at ${p.signPoints}/${p.signPoints}`), line);
    assert.ok(line.includes(`shear within ${p.shearPct}% at ${p.shearPoints}/${p.shearPoints}`), line);
  }
  assert.ok(out.includes(`range ${f2(p.ratioMin)} to ${f2(p.ratioMax)}`), 'term ratio range');
  assert.match(out, /wrc-pvelite-wrc297-reference: PASS/u);
  assert.ok(read('docs/AUDIT-AND-ROADMAP.md').includes(`FE/WRC ${f2(p.feWrcPadEdge)} at Cu, same governing point`));
});

// 3d. The γ sweep
ok('γ sweep: linear and log γ ranges from the sweep check\'s own output; 24 geometries, all solved', () => {
  const out = runCheck('wrc-gamma-sweep-check.mjs');
  const parse = (prefix) => out.split('\n')
    .map((l) => l.match(new RegExp(`^\\s+${prefix} (β \\S+ \\S+ γ \\d+): .*?(-?\\d+\\.\\d)%$`, 'u')))
    .filter(Boolean).map((m) => ({ key: m[1], pct: Number(m[2]) }));
  const linear = parse('linear');
  const log = parse('log');
  assert.equal(linear.length, N.sweep.points);
  assert.equal(log.length, N.sweep.points);
  const s = N.sweep;
  assert.equal(Math.min(...linear.map((d) => d.pct)), s.linearMin);
  assert.equal(Math.max(...linear.map((d) => d.pct)), s.linearMax);
  assert.deepEqual(linear.filter((d) => Math.abs(d.pct) > s.criterionPct).map((d) => d.key), [...s.linearOver]);
  assert.equal(Math.min(...log.map((d) => d.pct)), s.logMin);
  assert.equal(Math.max(...log.map((d) => d.pct)), s.logMax);
  assert.ok(read('scripts/wrc-gamma-sweep-check.mjs').includes(`TOLERANCE = ${s.criterionPct / 100}`));
  const again = parse('v3 linear'); const againLog = parse('v3 log');
  assert.equal(again.length, s.points); assert.equal(againLog.length, s.points);
  assert.deepEqual([Math.min(...again.map((d) => d.pct)), Math.max(...again.map((d) => d.pct))], [s.rerun.linearMin, s.rerun.linearMax]);
  assert.deepEqual([Math.min(...againLog.map((d) => d.pct)), Math.max(...againLog.map((d) => d.pct))], [s.rerun.logMin, s.rerun.logMax]);
  assert.deepEqual(againLog.filter((d) => Math.abs(d.pct) > s.criterionPct).map((d) => d.key), [...s.rerun.logOver]);
  const record = json('validation/wrc-gamma-sweep/gamma-sweep-v2.json');
  const geometries = new Set(record.points.map((pt) => `${pt.gamma}/${pt.beta}`));
  assert.equal(geometries.size, s.geometries);
  assert.ok(record.points.every((pt) => !pt.failed), 'every geometry solved');
});

// 3e. Lugs
ok('lugs: bands as asserted in the two lug checks; recorded values inside them; measured-once figures as recorded', () => {
  const l = N.lug;
  const b = (id) => `${id}: [${l.band[id].map(f2).join(', ')}]`;
  assert.ok(read('scripts/wrc-lug-fe-check.mjs').includes(`const ratioBand = { ${['P', 'Vc', 'Vl', 'Mc', 'Ml'].map(b).join(', ')} };`), 'ratio bands in wrc-lug-fe-check.mjs');
  const route = read('scripts/wrc-lug-fe-route-check.mjs');
  assert.ok(route.includes(`midRatio > ${f2(l.squareMidBand[0])} && midRatio < ${f2(l.squareMidBand[1])}`), 'mid-edge band');
  assert.ok(route.includes(`cornerRatio > ${f2(l.squareCornerBand[0])} && cornerRatio < ${f2(l.squareCornerBand[1])}`), 'corner band');

  const audit = read('docs/AUDIT-AND-ROADMAP.md').replace(/\r/gu, '');
  const row = (start) => {
    const line = audit.split('\n').find((x) => x.startsWith(`| ${start}`));
    assert.ok(line, `audit row ${start}`);
    return line.split('|').slice(2, 7).map((c) => (c.trim() ? Number(c.trim()) : null));
  };
  const [P, Vc, Vl, Mc, Ml] = row('200 along × 100 around (the app example');
  assert.deepEqual({ P, Vc, Vl, Mc, Ml }, { ...l.example });
  for (const id of Object.keys(l.example)) assert.ok(inBand(l.example[id], l.band[id]), `${id} ${l.example[id]} outside its band`);
  assert.ok(audit.includes(`${f2(l.squareMid)}× the round plug's edge stress`));
  assert.ok(audit.includes(`${f2(l.squareCorner)}× the round plug's edge stress`));
  assert.ok(inBand(l.squareMid, l.squareMidBand) && inBand(l.squareCorner, l.squareCornerBand));
  const footprints = ['200 along × 100 around', '200 along × 60 around', '100 along × 200 around', '100 × 100 square']
    .flatMap((start) => { const r = row(start); return [r[0], r[3], r[4]]; });
  assert.equal(Math.min(...footprints), l.footprintsMin);
  assert.equal(Math.max(...footprints), l.footprintsMax);
  assert.ok(read('scripts/wrc-lug-fe-check.mjs').includes(`edge peak by ${l.cornerMeshMinPct}–${l.cornerMeshMaxPct}%`));
});

// 4. The numbers are in the text the page shows
ok('each card\'s text shows its numbers', () => {
  const has = (id, ...parts) => { const t = cardText(id); for (const p of parts) assert.ok(t.includes(p), `${id}: "${p}" not on the card`); };
  has('caesar-nozzle', `γ ${N.caesar.gamma}`, `${N.caesar.worstPct.toFixed(1)}%`, `(${N.caesar.governing})`, `within ${N.caesar.tolerancePct}%`);
  has('gamma5-hand', `${N.gamma5.au.toFixed(2)} MPa`, N.gamma5.matchTo);
  has('sphere-hand', '47.75 MPa', '151.74 MPa', 'requested, not yet run', 'docs/SPHERE-BENCHMARK-REQUEST.md', '55.83 MPa', '54.35–74.12 MPa', N.sphere.matchTo);
  has('pvelite-wrc297', `${N.pvelite.siPoints} printed`, `${N.pvelite.signPoints} of ${N.pvelite.signPoints}`, f2(N.pvelite.feWrcPadEdge), 'not checked');
  has('gamma-sweep', '−15.4%', '−0.3%', '−8.1%', '+0.5%', `${N.sweep.points} interpolated`, 'γ 30 and γ 40');
  has('lug-fe', '0.57', '1.42', '0.62–0.80', '0.45–0.62', '1.05–1.45', '0.64–1.01', '23–29%');
  // FE figures no check holds are only ever under "measured once".
  assert.ok(byId('pvelite-wrc297').measuredOnce.some((t) => t.includes('1.19')));
  assert.ok(!byId('pvelite-wrc297').result.some((t) => t.includes('1.17')));
  assert.ok(byId('lug-fe').measuredOnce.some((t) => t.includes('0.64–1.01')));
});

console.log(`wrc benchmark page: ${passed} checks passed`);
