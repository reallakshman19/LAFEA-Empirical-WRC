/**
 * UG-28 / UG-33 external pressure by the chart method (src/app/extpressure/ug28.js, tables in ug28-tables.js) against
 * the benchmarks set in docs/UG28-EXTERNAL-PRESSURE.md before the first run (2026-12-20), tolerances unchanged:
 *  U1 the typed tables fall or rise the way the page does, row counts as on the page;
 *  U2 a listed point returns the listed value;
 *  U3 COMPRESS 2021 E4.4.1 cylinder: A within 3 % of 0.000192;  U4 its Pa with COMPRESS's B within 0.1 %;
 *  U5 COMPRESS E4.4.3 / E4.4.4 / E4.4.5 heads: A and Pa within 0.1 %;
 *  U6 Bentley KB0048623 head: A within 0.1 %, B and Pa within 1.5 %;
 *  U7 engtool's UG-28 default: Pa within 0.1 %;
 *  U8 Figure G recomputed against Table G, Do/t 50 to 150: every cell within 6 % and long cylinders within 2 %.
 *     U8 MISSED (recorded in the doc): worst cell 6.4 %, a cell out of line with its own table (U8b). So the recomputed Figure G is not used by default; this
 *     check holds the long-cylinder part, holds the miss where it was found, and holds the refusal beyond Table G;
 *  U9 the limits.
 * Pure arithmetic, under a second.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { TABLE_G, MATERIAL_TABLES } from '../src/app/extpressure/ug28-tables.js';
import { readFileSync } from 'node:fs';
import { UG28_FILLED_WARNING, UG28_RECOMPUTED_WARNING, factorAShell, factorB, figureGTheoryA, ug28Head, ug28Shell } from '../src/app/extpressure/ug28.js';
import { runUg28Case } from '../src/app/extpressure/ug28-case.js';
import { DEFAULT_EXT_PRESSURE_CASE, effectiveWall, normalizeExtPressureCase } from '../src/app/extpressure/extpressure-case.js';

const within = (a, b, tol, what) =>
  assert.ok(Math.abs(a / b - 1) <= tol, `${what}: ${a.toPrecision(6)} against ${b.toPrecision(6)} (${((a / b - 1) * 100).toFixed(3)} %, limit ${tol * 100} %)`);
const lines = [];

// U1: the tables as typed.
assert.equal(TABLE_G.length, 16, 'Table G: 16 rows of Do/t in hand (4 to 150)');
assert.deepEqual(TABLE_G.map((r) => r.doT), [4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150]);
assert.equal(TABLE_G.reduce((s, r) => s + r.rows.length, 0), 240, 'Table G: 240 cells typed in (counted on the page: 9+11+11+13+13+14+15+17+18+18+19+18+19+17+20+8)');
for (const row of TABLE_G) {
  for (let i = 1; i < row.rows.length; i += 1) {
    assert.ok(row.rows[i][0] > row.rows[i - 1][0], `Table G Do/t ${row.doT}: L/Do rises`);
    assert.ok(row.rows[i][1] <= row.rows[i - 1][1], `Table G Do/t ${row.doT}, L/Do ${row.rows[i][0]}: A falls`);
  }
  if (!row.partial) assert.equal(row.rows[row.rows.length - 1][0], 50, `Table G Do/t ${row.doT} ends at L/Do 50`);
}
// Across rows: at the same L/Do a thinner wall has the smaller A.
for (let k = 1; k < TABLE_G.length; k += 1) {
  for (const [L, A] of TABLE_G[k].rows) {
    const same = TABLE_G[k - 1].rows.find((r) => r[0] === L);
    if (same) assert.ok(A < same[1], `Table G L/Do ${L}: Do/t ${TABLE_G[k].doT} below Do/t ${TABLE_G[k - 1].doT}`);
  }
}
for (const tempRow of MATERIAL_TABLES['HA-5'].temps) {
  assert.equal(tempRow.rows.length, 11, `HA-5 ${tempRow.t} °C: 11 rows`);
  for (let i = 1; i < tempRow.rows.length; i += 1) {
    assert.ok(tempRow.rows[i][0] > tempRow.rows[i - 1][0] && tempRow.rows[i][1] > tempRow.rows[i - 1][1], `HA-5 ${tempRow.t} °C rises`);
  }
}
// The typed numbers are fixed: any edit to a cell changes these digests. They were taken after the second check of
// every cell against the page (2026-12-20). A real correction to a cell means checking it against the page again and
// writing the new digest here, in the same commit, with the reason.
const digest = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
assert.equal(digest(TABLE_G), '3d295c310c5a2565', 'Table G digest (a cell changed since the check against the page)');
assert.equal(digest(MATERIAL_TABLES), '50bd7cd3f1bfb368', 'material table digest (a cell changed since the check against the page)');
lines.push('U1 240 Table G cells, 33 HA-5 rows, digests');

// U2: listed points come back exactly.
for (const row of TABLE_G.filter((r) => !r.partial && r.doT >= 10)) {
  for (const [L, A] of row.rows) {
    if (L < 0.05) continue;
    const got = factorAShell(row.doT, L).A;
    assert.ok(Math.abs(got - Math.min(A, 0.1)) < 1e-12, `Table G Do/t ${row.doT} L/Do ${L}: ${got} for ${A}`);
  }
}
for (const tempRow of MATERIAL_TABLES['HA-5'].temps) {
  for (const [A, B] of tempRow.rows) {
    const got = factorB('HA-5', tempRow.t, A).B;
    assert.ok(Math.abs(got - B) < 1e-9, `HA-5 ${tempRow.t} °C A ${A}: ${got} for ${B}`);
  }
}
// Between listed points: on logarithms. At the geometric middle of two L/Do the answer is the geometric middle of
// their two A; the same for B between two A.
{
  const L = Math.sqrt(0.05 * 0.07);
  const got = factorAShell(100, L).A;
  assert.ok(Math.abs(got / Math.sqrt(0.0741 * 0.0398) - 1) < 1e-9, `Table G between points on logarithms (${got})`);
  const doT = Math.sqrt(80 * 100);
  const gotT = factorAShell(doT, 2).A;
  assert.ok(Math.abs(gotT / Math.sqrt(0.000895 * 0.000641) - 1) < 1e-9, `Table G between rows of Do/t on logarithms (${gotT})`);
  const B = factorB('HA-5', 20, Math.sqrt(0.004 * 0.006)).B;
  assert.ok(Math.abs(B / Math.sqrt(179 * 195) - 1) < 1e-9, `HA-5 between points on logarithms (${B})`);
}
lines.push('U2 exact, and on logarithms between');

// U3, U4: COMPRESS 2021 E4.4.1 (ASME PTB-4-2013), cylinder.
{
  const a = factorAShell(92.25 / 1, 636 / 92.25);
  within(a.A, 0.000192, 0.03, 'U3 COMPRESS E4.4.1 factor A');
  const r = ug28Shell({ Do: 92.25, t: 1, L: 636, B: 2761.819 });
  within(r.Pa, 39.92, 0.001, 'U4 COMPRESS E4.4.1 Pa');
  lines.push(`U3 A ${a.A.toExponential(4)} (COMPRESS 1.92e-4)`, `U4 Pa ${r.Pa.toFixed(3)} psi`);
}

// U5: COMPRESS 2021 E4.4.3, E4.4.4, E4.4.5 heads, with COMPRESS's own B.
for (const [name, Ro, t, B, A0, Pa0] of [
  ['E4.4.3 hemispherical', 77.3125, 2.8125, 15958.15, 0.004547, 580.53],
  ['E4.4.4 torispherical', 72.625, 0.5, 8098.2799, 0.000861, 55.7541],
  ['E4.4.5 ellipsoidal', 0.8786 * 92.25, 1, 13924.45, 0.001542, 171.8045],
]) {
  const r = ug28Head({ Ro, t, B });
  within(r.A, A0, 0.001, `U5 COMPRESS ${name} A`);
  within(r.Pa, Pa0, 0.001, `U5 COMPRESS ${name} Pa`);
}
lines.push('U5 three heads');

// U6: Bentley KB0048623, ellipsoidal head, SA-240 S32205, HA-5 at 45 °C.
{
  const r = ug28Head({ Ro: 448.45, t: 5, chart: 'HA-5', T: 45 });
  within(r.A, 0.001394, 0.001, 'U6 Bentley A');
  within(r.B, 129.3957, 0.015, 'U6 Bentley B');
  within(r.Pa, 1.4427, 0.015, 'U6 Bentley Pa');
  assert.equal(r.elastic, false, 'U6 right of the material line');
  lines.push(`U6 B ${r.B.toFixed(3)} MPa (Bentley 129.3957), Pa ${r.Pa.toFixed(4)} MPa (Bentley 1.4427)`);
}

// U7: engtool's UG-28 page, its default case.
{
  const r = ug28Shell({ Do: 48, t: 0.375, L: 120, A: 0.0005, B: 5000 });
  within(r.Pa, 52.083, 0.001, 'U7 engtool Pa');
  lines.push(`U7 Pa ${r.Pa.toFixed(3)} psi`);
}

// U8: Figure G recomputed against Table G, Do/t 50 to 150.
{
  let worst = 0;
  let worstAt = '';
  let worstLong = 0;
  for (const row of TABLE_G.filter((r) => r.doT >= 50)) {
    for (const [L, A] of row.rows) {
      const e = figureGTheoryA(row.doT, L) / A - 1;
      if (Math.abs(e) > Math.abs(worst)) {
        worst = e;
        worstAt = `Do/t ${row.doT}, L/Do ${L}`;
      }
      if (L >= 25) worstLong = Math.max(worstLong, Math.abs(e));
    }
  }
  assert.ok(worstLong <= 0.02, `U8 long cylinders within 2 % (${(worstLong * 100).toFixed(2)} %)`);
  // The recorded miss: it must stay where it was found, not grow and not move.
  assert.equal(worstAt, 'Do/t 50, L/Do 0.088', `U8 worst cell moved to ${worstAt}`);
  assert.ok(worst > 0.06 && worst < 0.065, `U8 worst cell ${(worst * 100).toFixed(2)} % (recorded 6.4 %)`);
  // Since the rows to Do/t 1000 came in (docs/EXTERNAL-PRESSURE-MORE.md), the recomputed Figure G is used only where a
  // row in hand has no value, and is refused there unless asked for.
  assert.throws(() => factorAShell(200, 4), /no value here/u, 'in a gap of Table G: refused by default');
  // U8b, why (2026-12-23): that one cell is out of line with the table itself. At a row's short end the curve's slope (log A
  // against log L/Do) eases from the first step to the second; only at this cell does it steepen. Every other cell is within 1.5 % of the
  // formula. And both A values lie on the flat end of every material curve in hand, so the allowable pressure is the same.
  const slope = ([L1, A1], [L2, A2]) => Math.log(A2 / A1) / Math.log(L2 / L1);
  const breaks = TABLE_G.filter((r) => Math.abs(slope(r.rows[1], r.rows[2])) > Math.abs(slope(r.rows[0], r.rows[1])) + 0.03).map((r) => `Do/t ${r.doT}, L/Do ${r.rows[0][0]}`);
  assert.deepEqual(breaks, [worstAt], 'U8b: the only row whose slope steepens after its first cell');
  const others = TABLE_G.filter((r) => r.doT >= 50).flatMap((r) => r.rows.filter(([L]) => `Do/t ${r.doT}, L/Do ${L}` !== worstAt).map(([L, A]) => Math.abs(figureGTheoryA(r.doT, L) / A - 1)));
  const worstOther = Math.max(...others);
  assert.ok(worstOther <= 0.015, `U8b: every other cell within 1.5 % (${(worstOther * 100).toFixed(2)} %)`);
  for (const [chart, temperatures] of [['HA-5', [40, 200]], ['CS-2', [40, 200, 400]]]) {
    for (const T of temperatures) assert.equal(factorB(chart, T, 0.093, { elasticModulus: 195000 }).B, factorB(chart, T, figureGTheoryA(50, 0.088), { elasticModulus: 195000 }).B, `U8b: ${chart} at ${T} °C gives the same B for both`);
  }
  lines.push(`U8b the missed cell is the only one out of line with its own row; every other within ${(worstOther * 100).toFixed(1)} %; the same factor B either way`);
  lines.push(`U8 MISS kept: worst ${(worst * 100).toFixed(1)} % at ${worstAt}; long ${(worstLong * 100).toFixed(2)} %; a Table G gap refused unless asked for`);
}

// U9: the limits.
{
  assert.equal(factorAShell(100, 80).lOverDoUsed, 50, 'L/Do above 50 taken as 50');
  assert.equal(factorAShell(100, 80).A, factorAShell(100, 50).A);
  assert.equal(factorAShell(100, 0.02).lOverDoUsed, 0.05, 'L/Do below 0.05 taken as 0.05');
  assert.equal(factorAShell(10, 0.05).A, 0.1, 'A above 0.1 taken as 0.1');
  assert.throws(() => factorAShell(8, 2), /UG-28\(c\)\(2\)/, 'Do/t below 10 refused');
  assert.throws(() => factorB('HA-5', 400, 0.001), /outside/, 'a temperature outside HA-5 refused');
  assert.throws(() => factorB('CS-1', 100, 0.001), /No material table/, 'a chart not in hand refused');
  // Left of the material line: Pa = 2AE/(3·Do/t) with the E given.
  const r = ug28Shell({ Do: 1000, t: 10, L: 50000, chart: 'HA-5', T: 20, elasticModulus: 195000 });
  assert.equal(r.elastic, true, 'a long thin shell is left of the HA-5 line');
  within(r.Pa, (2 * r.A * 195000) / (3 * 100), 1e-12, 'elastic Pa');
  lines.push('U9 limits');
}

// The case on the tab. Kept apart from the FE: the code check's modules import nothing of the FE's.
{
  for (const f of ['ug28.js', 'ug28-case.js', 'ug28-tables.js']) {
    const src = readFileSync(new URL(`../src/app/extpressure/${f}`, import.meta.url), 'utf8');
    assert.ok(!/from '\.\/extpressure-(fe|case|theory|worker)/u.test(src), `${f} imports nothing from the FE or the theory`);
  }
  const start = normalizeExtPressureCase(DEFAULT_EXT_PRESSURE_CASE);
  assert.ok(Math.abs(runUg28Case(start).shell.doT - 610 / (6.35 * 0.875)) < 1e-12, 'the start: its wall less 12.5 %');
  // The walls below are the walls used: no mill tolerance, as when these cases were recorded.
  const c = { ...start, pipe: { ...start.pipe, millTolerance: 0 } };
  const u = runUg28Case(c);
  assert.equal(u.ok, true);
  assert.equal(u.shell.needsB, true, 'the example: B typed in, none typed, so B is asked for');
  assert.ok(Math.abs(u.shell.doT - 610 / effectiveWall(c)) < 1e-12, 'the wall used is the case\'s');
  const viaTable = runUg28Case({ ...c, ug28: { ...c.ug28, chart: 'HA-5', temperature: 20 } });
  assert.ok(Math.abs(viaTable.shell.Pa - ug28Shell({ Do: 610, t: 6.35, L: 3000, chart: 'HA-5', T: 20, elasticModulus: 200000 }).Pa) < 1e-12, 'the case runs the shell check');
  const typed = runUg28Case({ ...c, ug28: { ...c.ug28, B: 50, headRo: 448.45, headT: 5, headB: 129.3957 } });
  assert.ok(Math.abs(typed.shell.Pa - (4 * 50) / (3 * (610 / 6.35))) < 1e-12, 'typed B: Pa = 4B/3(Do/t)');
  assert.ok(Math.abs(typed.head.Pa - 129.3957 / 89.69) < 1e-12, 'typed head B: Pa = B/(Ro/t)');
  // Do/t 203, L/Do 4.9 on the tab: inside the Do/t 200 row's gap (L/Do 2 to 12), so the anchored recomputed Figure G,
  // with its warning (the owner's choice, 2026-12-20; docs/EXTERNAL-PRESSURE-MORE.md).
  const tall = runUg28Case({ ...c, pipe: { ...c.pipe, wall: 3 } });
  assert.equal(tall.shell.error, undefined, 'a Table G gap on the tab: calculated');
  assert.ok(tall.shell.notes.includes(UG28_FILLED_WARNING), 'a Table G gap: the warning is on the result');
  assert.ok(!tall.shell.notes.includes(UG28_RECOMPUTED_WARNING), 'the old above-125 warning is not used now');
  assert.match(UG28_FILLED_WARNING, /not read from Table G/u);
  const tabled = runUg28Case({ ...c, pipe: { ...c.pipe, wall: 2 }, rings: { ...c.rings, spacing: 610 } });
  assert.equal(tabled.shell.source, 'Table G', 'Do/t 305, L/Do 1 on the tab: from Table G, no fill');
  assert.ok(!tabled.shell.notes.some((n) => n.startsWith('Warning')), 'from Table G: no warning');
  const inTable = runUg28Case({ ...c, ug28: { ...c.ug28, B: 50 } });
  assert.ok(!inTable.shell.notes.includes(UG28_FILLED_WARNING), 'inside Table G: no warning');
  const huge = runUg28Case({ ...c, pipe: { ...c.pipe, outsideDiameter: 20000, wall: 10 } });
  assert.match(huge.shell.error, /above Figure G's last line/u, 'Do/t above 1000: refused');
  lines.push('the tab\'s case');
}

console.log(`wrc-ug28-check: ${lines.join('; ')}. PASS`);
