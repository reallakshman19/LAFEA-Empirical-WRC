/**
 * Table G to Do/t 1000 and Table CS-2 (src/app/extpressure/ug28-tables-more.js, used by ug28.js) against the
 * benchmarks set in docs/EXTERNAL-PRESSURE-MORE.md before the first run (2026-12-20), tolerances unchanged:
 *  G1 the new Do/t 150 row equals PR 105's 2023 partial row where both have values;
 *  G2 the new rows fall with L/Do and with Do/t; rows that run to L/Do 50 end at 1.1/(Do/t)² within 1 %;
 *  G3 the anchored gap fill, tried on points held back from rows that are whole there: each within 3 %;
 *  G4 the recomputed Figure G (not anchored) against every new cell: reported, no pass mark;
 *  G5 every listed new point comes back exactly;
 *  C1 CS-2 rises with A then is flat, falls with temperature, E falls with temperature;
 *  C2 the customary CS-2 points equal the metric ones (A equal, B within 0.5 %);
 *  C3 a listed CS-2 point comes back exactly.
 * Pure arithmetic, a few seconds.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { TABLE_G } from '../src/app/extpressure/ug28-tables.js';
import { CS2_CUSTOMARY_POINTS, CS2_TABLE, TABLE_G_HIGH } from '../src/app/extpressure/ug28-tables-more.js';
import { MATERIAL_CHARTS, TABLE_G_ROWS, UG28_FILLED_WARNING, factorAShell, factorB, figureGTheoryA, rowFactorA, ug28Shell } from '../src/app/extpressure/ug28.js';

const rel = (a, b) => a / b - 1;
const lines = [];
const PSI = 0.0068948; // MPa per psi

// The supplied numbers are fixed: any edit to a cell changes these digests. Taken from the owner's CSV as typed in
// (2026-12-20). A correction means checking against the source again and writing the new digest here, with the reason.
const digest = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
const DIGESTS = { tableG: '6f01e346017c4ee8', cs2: 'af091d7e66ae1e19' };
assert.equal(digest(TABLE_G_HIGH), DIGESTS.tableG, 'Table G (Do/t 150 to 1000) digest: a cell changed since it was typed in');
assert.equal(digest(CS2_TABLE), DIGESTS.cs2, 'CS-2 digest: a cell changed since it was typed in');
assert.deepEqual(TABLE_G_HIGH.map((r) => r.doT), [150, 200, 250, 300, 400, 500, 600, 800, 1000]);
assert.equal(TABLE_G_HIGH.reduce((s, r) => s + r.rows.length, 0), 140, 'Table G: 140 new cells, as in the owner\'s CSV');
assert.equal(CS2_TABLE.temps.reduce((s, r) => s + r.rows.length, 0), 47, 'CS-2: 47 metric points, as in the owner\'s CSV');

// G1: the one row both sets have.
{
  const old = TABLE_G.find((r) => r.doT === 150);
  const now = TABLE_G_HIGH.find((r) => r.doT === 150);
  assert.equal(old.rows.length, 8);
  for (const [L, A] of old.rows) {
    const same = now.rows.find((p) => p[0] === L);
    assert.ok(same, `G1 Do/t 150, L/Do ${L} in the new row`);
    assert.equal(same[1], A, `G1 Do/t 150, L/Do ${L}: 2015 ${same[1]}, 2023 ${A}`);
  }
  lines.push('G1 Do/t 150: 8 of 8 equal (2015 and 2023)');
}

// G2: the new rows as typed.
{
  let worstEnd = 0;
  for (const row of TABLE_G_HIGH) {
    for (let i = 1; i < row.rows.length; i += 1) {
      assert.ok(row.rows[i][0] > row.rows[i - 1][0], `G2 Do/t ${row.doT}: L/Do rises at ${row.rows[i][0]}`);
      assert.ok(row.rows[i][1] <= row.rows[i - 1][1], `G2 Do/t ${row.doT}, L/Do ${row.rows[i][0]}: A falls`);
    }
    for (const [lo, hi] of row.gaps) {
      assert.ok(row.rows.some((p) => p[0] === lo) && row.rows.some((p) => p[0] === hi), `G2 Do/t ${row.doT}: gap ${lo} to ${hi} has both ends`);
    }
    const last = row.rows.at(-1);
    assert.equal(row.tail, last[0] < 50, `G2 Do/t ${row.doT}: tail flag`);
    if (!row.tail) worstEnd = Math.max(worstEnd, Math.abs(rel(last[1], 1.1 / row.doT ** 2)));
  }
  assert.ok(worstEnd <= 0.01, `G2 long-cylinder ends within 1 % (${(worstEnd * 100).toFixed(2)} %)`);
  // At the same L/Do a larger Do/t has the smaller A (every pair of rows in use, 4 to 1000).
  for (let k = 1; k < TABLE_G_ROWS.length; k += 1) {
    for (const [L, A] of TABLE_G_ROWS[k].rows) {
      const same = TABLE_G_ROWS[k - 1].rows.find((r) => r[0] === L);
      if (same) assert.ok(A < same[1], `G2 L/Do ${L}: Do/t ${TABLE_G_ROWS[k].doT} below Do/t ${TABLE_G_ROWS[k - 1].doT}`);
    }
  }
  lines.push(`G2 rows fall; long-cylinder ends within ${(worstEnd * 100).toFixed(2)} % of 1.1/(Do/t)²`);
}

// G3: the anchored fill where the answer is known. A trial row keeps the points outside the made-up gap (or up to the
// made-up end) and must give back the held-back ones.
{
  const row = (doT) => TABLE_G_HIGH.find((r) => r.doT === doT);
  const trials = [
    { doT: 150, gap: [2, 12] },
    { doT: 300, gap: [2, 14] },
    { doT: 600, gap: [0.1, 0.4] },
    { doT: 600, gap: [1, 8.4] },
    { doT: 1000, gap: [0.09, 0.7] },
    { doT: 150, end: 16 },
    { doT: 600, end: 4 },
  ];
  let worst = 0;
  let worstAt = '';
  let worstPlain = 0;
  const report = [];
  for (const tr of trials) {
    const r = row(tr.doT);
    const pts = r.rows.map(([L, A]) => [L, A]);
    const kept = tr.gap ? pts.filter(([L]) => L <= tr.gap[0] || L >= tr.gap[1]) : pts.filter(([L]) => L <= tr.end);
    const held = pts.filter((p) => !kept.includes(p));
    assert.ok(held.length > 0, `G3 trial ${JSON.stringify(tr)} holds points back`);
    const trial = { doT: tr.doT, rows: kept, gaps: tr.gap ? [tr.gap] : [], tail: !!tr.end };
    let w = 0;
    for (const [L, A] of held) {
      const got = rowFactorA(trial, L);
      assert.equal(got.filled, true, `G3 Do/t ${tr.doT} L/Do ${L}: filled`);
      const e = rel(got.A, A);
      if (Math.abs(e) > Math.abs(w)) w = e;
      if (Math.abs(e) > Math.abs(worst)) { worst = e; worstAt = `Do/t ${tr.doT}, L/Do ${L}`; }
      // For the record: plain log-log across the gap (no tail).
      if (tr.gap) {
        const lo = kept.filter(([x]) => x <= tr.gap[0]).at(-1);
        const hi = kept.find(([x]) => x >= tr.gap[1]);
        const f = (Math.log(L) - Math.log(lo[0])) / (Math.log(hi[0]) - Math.log(lo[0]));
        const plain = Math.exp(Math.log(lo[1]) + f * (Math.log(hi[1]) - Math.log(lo[1])));
        worstPlain = Math.max(worstPlain, Math.abs(rel(plain, A)));
      }
    }
    report.push(`${tr.gap ? `gap ${tr.gap.join('-')}` : `past ${tr.end}`} at ${tr.doT}: ${(w * 100).toFixed(2)} %`);
  }
  console.log(`G3 detail: ${report.join('; ')}; plain log-log across the gaps would be ${(worstPlain * 100).toFixed(1)} % at worst`);
  assert.ok(Math.abs(worst) <= 0.03, `G3 anchored fill within 3 % (worst ${(worst * 100).toFixed(2)} % at ${worstAt})`);
  lines.push(`G3 worst ${(worst * 100).toFixed(2)} % at ${worstAt} (plain log-log ${(worstPlain * 100).toFixed(1)} %)`);
}

// G4: the recomputed Figure G, not anchored, against every new cell. Reported only.
{
  const per = [];
  let worst = 0;
  let worstAt = '';
  for (const row of TABLE_G_HIGH) {
    let w = 0;
    for (const [L, A] of row.rows) {
      const e = rel(figureGTheoryA(row.doT, L), A);
      if (Math.abs(e) > Math.abs(w)) w = e;
      if (Math.abs(e) > Math.abs(worst)) { worst = e; worstAt = `Do/t ${row.doT}, L/Do ${L}`; }
    }
    per.push(`${row.doT}: ${(w * 100).toFixed(1)} %`);
  }
  console.log(`G4 recomputed Figure G against the new rows, worst per row: ${per.join(', ')}`);
  lines.push(`G4 (report) worst ${(worst * 100).toFixed(1)} % at ${worstAt}`);
}

// G5: listed points exact; between rows of Do/t on logarithms; filled points carry the warning; refused unless asked.
{
  for (const row of TABLE_G_HIGH) {
    for (const [L, A] of row.rows) {
      const got = factorAShell(row.doT, L);
      assert.ok(Math.abs(got.A - A) < 1e-12, `G5 Do/t ${row.doT} L/Do ${L}: ${got.A} for ${A}`);
      assert.equal(got.source, 'Table G');
    }
  }
  const doT = Math.sqrt(300 * 400);
  const between = factorAShell(doT, 2).A;
  assert.ok(Math.abs(between / Math.sqrt(0.000124 * 0.0000808) - 1) < 1e-9, 'G5 between rows 300 and 400 on logarithms');
  const mid = factorAShell(137, 1);
  assert.equal(mid.source, 'Table G', 'G5 between 125 (2023) and 150 (2015): table');
  assert.throws(() => factorAShell(500, 4), /no value here/u, 'G5 a gap refused unless asked');
  const gap = factorAShell(500, 4, { allowTheory: true });
  assert.ok(gap.notes.includes(UG28_FILLED_WARNING), 'G5 a filled A carries the warning');
  assert.match(gap.source, /anchored/u);
  assert.ok(gap.A < 0.000118 && gap.A > 0.0000088, 'G5 the fill lies between the gap\'s ends');
  const tail = factorAShell(1000, 10, { allowTheory: true });
  assert.ok(tail.notes.includes(UG28_FILLED_WARNING) && tail.A < 0.00000957, 'G5 past a row\'s end: filled, below its last A');
  const halfway = factorAShell(450, 4, { allowTheory: true });
  assert.ok(halfway.notes.includes(UG28_FILLED_WARNING), 'G5 between rows where one is filled: the warning');
  assert.throws(() => factorAShell(1001, 1, { allowTheory: true }), /last line, 1000/u, 'G5 above 1000 refused');
  // The fill meets the table at both ends of each gap and at a row's end (no step where the table stops).
  for (const row of TABLE_G_ROWS.filter((r) => r.gaps.length || r.tail)) {
    const at = (L) => row.rows.find((p) => p[0] === L)[1];
    for (const [lo, hi] of row.gaps) {
      assert.ok(Math.abs(rel(rowFactorA(row, lo * (1 + 1e-9)).A, at(lo))) < 1e-6, `G5 Do/t ${row.doT}: the fill meets the table at L/Do ${lo}`);
      assert.ok(Math.abs(rel(rowFactorA(row, hi * (1 - 1e-9)).A, at(hi))) < 1e-6, `G5 Do/t ${row.doT}: the fill meets the table at L/Do ${hi}`);
    }
    if (row.tail) {
      const last = row.rows.at(-1);
      assert.ok(Math.abs(rel(rowFactorA(row, last[0] * (1 + 1e-9)).A, last[1])) < 1e-6, `G5 Do/t ${row.doT}: the fill meets the row's end`);
    }
  }
  lines.push('G5 exact; refused or warned where filled');
}

// C1: CS-2 as typed.
{
  assert.equal(MATERIAL_CHARTS['CS-2'], CS2_TABLE, 'C1 CS-2 is offered for factor B');
  assert.doesNotThrow(() => factorB('CS-2', 20, 0.002), 'C1 CS-2 at 20 °C: its top curve reads "up to 150 °C"');
  const temps = CS2_TABLE.temps;
  assert.deepEqual(temps.map((r) => r.t), [150, 260, 370, 425, 480]);
  for (const r of temps) {
    for (let i = 1; i < r.rows.length; i += 1) {
      assert.ok(r.rows[i][0] > r.rows[i - 1][0], `C1 CS-2 ${r.t} °C: A rises`);
      assert.ok(r.rows[i][1] >= r.rows[i - 1][1], `C1 CS-2 ${r.t} °C: B does not fall`);
    }
  }
  for (let k = 1; k < temps.length; k += 1) {
    assert.ok(temps[k].E < temps[k - 1].E, `C1 E falls from ${temps[k - 1].t} to ${temps[k].t} °C`);
    for (const A of [0.0005, 0.001, 0.003, 0.01, 0.05]) {
      assert.ok(factorB('CS-2', temps[k].t, A).B < factorB('CS-2', temps[k - 1].t, A).B, `C1 at A ${A}: ${temps[k].t} °C below ${temps[k - 1].t} °C`);
    }
  }
  // The step at each curve's first point, from its own E (reported: the code's rule B = AE/2 left of the line).
  const steps = temps.map((r) => `${r.t} °C ${((rel((r.rows[0][0] * r.E) / 2, r.rows[0][1])) * 100).toFixed(1)} %`);
  console.log(`C1 A·E/2 at each curve's first point against its B: ${steps.join(', ')}`);
  lines.push('C1 CS-2 rises, falls with temperature, E falls');
}

// C2: customary against metric.
{
  const match = { 300: 150, 500: 260, 700: 370 };
  let worst = 0;
  for (const p of CS2_CUSTOMARY_POINTS) {
    const curve = CS2_TABLE.temps.find((r) => r.t === match[p.tF]);
    const same = curve.rows.find((r) => r[0] === p.A);
    assert.ok(same, `C2 ${p.tF} °F, A ${p.A}: the same A in the ${curve.t} °C curve`);
    worst = Math.max(worst, Math.abs(rel(p.Bpsi * PSI, same[1])));
  }
  assert.ok(worst <= 0.005, `C2 customary B within 0.5 % (${(worst * 100).toFixed(2)} %)`);
  lines.push(`C2 4 customary points, B within ${(worst * 100).toFixed(2)} %`);
}

// C3: listed points; temperature limits; E from the table left of the line.
{
  for (const r of CS2_TABLE.temps) {
    for (const [A, B] of r.rows.slice(1)) {
      const got = factorB('CS-2', r.t, A);
      assert.ok(Math.abs(got.B - B) < 1e-9 && got.elastic === false, `C3 CS-2 ${r.t} °C A ${A}: ${got.B} for ${B}`);
    }
  }
  const cold = factorB('CS-2', 20, 0.002);
  assert.equal(cold.B, 103, 'C3 below 150 °C: the "up to 150 °C" curve');
  assert.throws(() => factorB('CS-2', 500, 0.002), /outside/u, 'C3 above 480 °C refused');
  const mid = factorB('CS-2', 315, 0.001);
  assert.ok(Math.abs(mid.B - (68.9 + 0.5 * (55.2 - 68.9))) < 1e-9, 'C3 linear in temperature');
  const left = factorB('CS-2', 260, 0.00001, { elasticModulus: 999 });
  assert.ok(left.elastic && left.E === 186000 && Math.abs(left.B - (0.00001 * 186000) / 2) < 1e-12, 'C3 left of the line: the table\'s own E');
  const r = ug28Shell({ Do: 1000, t: 10, L: 2000, chart: 'CS-2', T: 150 });
  assert.ok(Math.abs(r.Pa - (4 * r.B) / 300) < 1e-12 && !r.elastic, 'C3 a shell by CS-2');
  lines.push('C3 exact; up to 150 °C; refused above 480 °C');
}

console.log(`wrc-ug28-tables-more-check: ${lines.join('; ')}. PASS`);
