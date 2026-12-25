/**
 * Vessel skirt, the hand checks (src/app/skirt/skirt-hand.js, skirt-case.js). Criteria set before the first run
 * (docs/SKIRT.md, W1).
 *  1. W1: the owner's CRF workbook "vessel skirt temp" (CRF-4-1, Enhanced stress report, Sample 1), its sample as
 *     cached in the .xlsx (formulas read with openpyxl, 2026-12-20): every intermediate within 1e-9 relative, with the
 *     two rows of the workbook's carbon-steel expansion table the sample uses (70 °F: 0, 100 °F: 0.23 in/100 ft).
 *  2. The digitised chart as the workbook holds it: 69 points, F in steps of 1/138, the one step that goes the wrong way.
 *  3. Fin theory is the chart: c = 0.444 is the best 3-decimal fit of tanh(x)/x, RMS 0.0065, worst point 0.026.
 *  4. Fin profile: its average is tanh(mh)/mh.
 *  5. Shell theory: the end conditions, the differential equation, and the limit of a flat temperature.
 *  6. The case: sources, the starting case's numbers, the insulation choice, refusals.
 *  7. The optional thermal range screen against 3·S: none when S is blank.
 */
import assert from 'node:assert/strict';
import {
  FIN_CHART_CONSTANT, WORKBOOK_F_TABLE, finFraction, finMean, finSkirt, shellSkirt, toC, workbookF, workbookSkirt,
} from '../src/app/skirt/skirt-hand.js';
import { buildSkirtRecordHtml } from '../src/app/skirt/skirt-record.js';
import { skirtSketchSvg } from '../src/app/skirt/skirt-sketch.js';
import { DEFAULT_SKIRT_CASE, RANGE_FACTOR, SKIRT_FIELDS, WORKBOOK_CS_ALPHA, feMissingInputs, normalizeSkirtCase, runSkirtCase, skirtFieldStates, withInsulation, withSkirtInput } from '../src/app/skirt/skirt-case.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const rel = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.max(Math.abs(b), 1e-300), `${what}: ${a} vs ${b}`);

// 1. W1, the workbook's sample.
{
  const table = [[toC(70), 0], [toC(100), 0.23 / 1200]];
  const r = workbookSkirt({ ambientC: 25, topC: 80, K: 1, heightMm: 3250, thicknessMm: 18, expansion: { table } });
  const cached = {
    ambientF: 77, topF: 176, deltaF: 99, chartParameter: 12.666277660524445, F: 0.1799545097063446, deltaPrimeF: 17.82,
    meanF: 94.82, meanC: 34.9, eMean: 0.0001585722222222222, eAmbient: 4.472222222222223e-05, strain: 0.00011399999999999998,
    growthMm: 0.37049999999999994,
  };
  for (const [key, value] of Object.entries(cached)) rel(r[key], value, 1e-9, key);
  assert.equal(r.Frounded, 0.18);
  assert.equal(r.beyondChart, false);
  ok('1 W1 the CRF workbook sample: K·h/√t, F, ΔT\', T\' (°F, °C), both expansions, their difference and the growth');
}

// 2. The chart as the workbook holds it.
{
  assert.equal(WORKBOOK_F_TABLE.length, 69);
  WORKBOOK_F_TABLE.forEach(([x, F], i) => {
    assert.equal(x, i * 0.5);
    const steps = F * 138;
    assert.ok(Math.abs(steps * 10 - Math.round(steps * 10)) < 1e-9, `F at ${x} is a tenth of a 1/138 step`);
  });
  const wrongWay = WORKBOOK_F_TABLE.slice(1).filter(([, F], i) => F > WORKBOOK_F_TABLE[i][1]).map(([x]) => x);
  assert.deepEqual(wrongWay, [15], 'one step goes the wrong way, 14.5 to 15');
  assert.equal(workbookF(0), 1);
  assert.equal(workbookF(40), WORKBOOK_F_TABLE.at(-1)[1], 'held at the last point beyond 34');
  rel(workbookF(12.25), (26 / 138 + 25 / 138) / 2, 1e-12, 'linear between points');
  ok('2 the digitised chart: 69 points in 1/138 steps, one step the wrong way (14.5 → 15), linear, held beyond 34');
}

// 3. Fin theory is the chart.
{
  const fit = (c) => {
    let sum = 0; let worst = 0;
    for (const [x, F] of WORKBOOK_F_TABLE) {
      const e = (x === 0 ? 1 : Math.tanh(c * x) / (c * x)) - F;
      sum += e * e; worst = Math.max(worst, Math.abs(e));
    }
    return { rms: Math.sqrt(sum / WORKBOOK_F_TABLE.length), worst };
  };
  let best = null;
  for (let k = 300; k <= 600; k += 1) { const c = k / 1000; const f = fit(c); if (!best || f.rms < best.rms) best = { c, ...f }; }
  assert.equal(best.c, FIN_CHART_CONSTANT);
  assert.ok(best.rms < 0.0065 && best.worst < 0.027, `rms ${best.rms}, worst ${best.worst}`);
  // An exponential decay (CRF vessel-skirt.js's shape) fits far worse.
  let expBest = Infinity;
  for (let k = 100; k <= 1000; k += 1) {
    const c = k / 1000;
    const s = Math.sqrt(WORKBOOK_F_TABLE.reduce((a, [x, F]) => a + ((x === 0 ? 1 : (1 - Math.exp(-c * x)) / (c * x)) - F) ** 2, 0) / WORKBOOK_F_TABLE.length);
    expBest = Math.min(expBest, s);
  }
  assert.ok(expBest > 4 * best.rms, `exponential rms ${expBest}`);
  ok(`3 the chart is fin theory tanh(x)/x, x = ${FIN_CHART_CONSTANT}·K·h/√t: RMS ${best.rms.toFixed(4)}, worst ${best.worst.toFixed(3)}; an exponential decay fits ${(expBest / best.rms).toFixed(1)} times worse`);
}

// 4. Fin profile and its mean.
{
  for (const mh of [0.3, 2, 5.6, 15]) {
    const h = 3000;
    const m = mh / h;
    let s = 0;
    const n = 20000;
    for (let i = 0; i < n; i += 1) s += finFraction(m, h, ((i + 0.5) * h) / n);
    rel(s / n, finMean(m, h), 1e-7, `mean at mh ${mh}`); // midpoint rule, 20,000 strips
    assert.equal(finFraction(m, h, 0), 1);
  }
  const f = finSkirt({ ambientC: 25, topC: 80, K: 1, heightMm: 3250, thicknessMm: 18, alpha: 1.15e-5 });
  rel(f.F, 0.17781021262642965, 1e-12, 'fin F on the sample');
  ok(`4 the fin's average is tanh(mh)/mh; on the sample F ${f.F.toFixed(4)} against the workbook's 0.1800`);
}

// 5. Shell theory.
{
  const p = { radius: 1027, thickness: 18, E: 200000, nu: 0.3, alpha: 1.15e-5, theta0: 55, m: 1 / 578, height: 3250 };
  for (const profile of ['fin', 'exp']) {
    const s = shellSkirt({ ...p, profile });
    rel(s.w(0), p.radius * p.alpha * p.theta0, 1e-12, 'w(0)');
    assert.ok(Math.abs(s.w1(0)) < 1e-12 * p.radius * p.alpha * p.theta0, 'w\'(0) = 0');
    // D w'''' + (E t / R²) w = (E t / R) α θ(x), by finite differences on w''.
    for (const x of [20, 100, 400]) {
      const hstep = 0.5;
      const w4 = (s.w2(x + hstep) - 2 * s.w2(x) + s.w2(x - hstep)) / (hstep * hstep);
      const lhs = s.D * w4 + ((p.E * p.thickness) / p.radius ** 2) * s.w(x);
      const rhs = ((p.E * p.thickness) / p.radius) * p.alpha * s.theta(x);
      assert.ok(Math.abs(lhs - rhs) < 1e-4 * Math.abs(rhs), `equation at ${x}: ${lhs} vs ${rhs}`);
    }
  }
  const flat = shellSkirt({ ...p, m: 1e-9 });
  assert.ok(Math.abs(flat.topBending) < 1e-6, 'a flat temperature bends nothing');
  ok('5 shell theory: w(0) = R·α·θ0, no rotation at the top, the equation holds, no bending for a flat temperature');
}

// 6. The case.
{
  const c = normalizeSkirtCase(DEFAULT_SKIRT_CASE);
  const src = skirtFieldStates(c);
  assert.equal(src['skirt.height'].text, 'Source: Example (CRF vessel skirt workbook)');
  assert.equal(src['material.E'].text, 'Source: Placeholder (not from a code table)');
  assert.equal(src['vessel.insideRadius'].text, 'Source: Example value (not in the workbook)');
  assert.ok(Object.values(src).every((s) => s.state !== 'database'), 'nothing here is from the engineering database');
  rel(WORKBOOK_CS_ALPHA, 1.15e-5, 1e-12, 'workbook CS slope');
  const r = runSkirtCase(c);
  assert.ok(r.ok);
  rel(r.workbook.meanC, 34.9, 1e-12, 'T\'');
  rel(r.workbook.growthMm, 0.3700125, 1e-9, 'growth with the mean coefficient');
  rel(r.shell.topBending, 38.24501550410229, 1e-9, 'shell estimate');
  const bare = withInsulation(c, 'BARE');
  assert.equal(bare.skirt.K, 2.7);
  assert.match(skirtFieldStates(bare)['skirt.K'].text, /The workbook's K for this insulation/u);
  assert.deepEqual(withSkirtInput(bare, 'skirt.K', 2).skirt, { ...bare.skirt, K: 2, insulation: 'TYPED' }, 'a typed K is the user\'s own');
  const rb = runSkirtCase(bare);
  assert.ok(rb.workbook.meanC < r.workbook.meanC, 'a bare skirt is cooler on average');
  const bad = runSkirtCase({ ...c, design: { topC: 20, ambientC: 25 }, skirt: { ...c.skirt, wall: 0 } });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.reasons, ['The top of the skirt must be hotter than ambient.', 'The skirt wall must be above zero.']);
  // A blank is asked for by name: the hand check's own stop it, the shell estimate's stop that, and any stops the FE.
  for (const [path, label] of Object.values(SKIRT_FIELDS).flat().filter((f) => f[4]?.required !== false && f[0] !== 'skirt.insulation')) {
    const blank = withSkirtInput(c, path, '');
    const run = runSkirtCase(blank);
    const hand = !path.startsWith('vessel') && !['material.alphaTop', 'material.E', 'material.nu'].includes(path);
    assert.equal(run.ok, !hand, path);
    if (hand) assert.deepEqual(run.reasons, [`Input required: ${label}.`]);
    assert.deepEqual([run.missing, feMissingInputs(blank)], [[label], [label]], path);
    if (['material.alphaTop', 'material.E', 'material.nu', 'vessel.skirtInsideRadius'].includes(path)) assert.deepEqual([run.shell, run.shellReasons], [null, [`Input required: ${label}.`]]);
  }
  assert.throws(() => workbookSkirt({ ambientC: 25, topC: 80, K: 1, heightMm: 3250, thicknessMm: 18, expansion: { table: [[0, 0], [30, 1e-4]] } }), /past the end/u);
  ok('6 the case: sources, T\' 34.9 °C, growth 0.3700 mm with the mean coefficient, shell estimate 38.2 MPa, insulation, refusals');
}

// 7. The 3·S screen.
{
  const none = runSkirtCase(DEFAULT_SKIRT_CASE);
  assert.ok(Number.isNaN(none.rangeLimit) && !none.shell.screen, 'no screen without S');
  assert.equal(skirtFieldStates(normalizeSkirtCase(DEFAULT_SKIRT_CASE))['design.S'].state, 'empty');
  const r = runSkirtCase({ ...DEFAULT_SKIRT_CASE, design: { ...DEFAULT_SKIRT_CASE.design, S: 138 } });
  assert.equal(RANGE_FACTOR, 3);
  rel(r.rangeLimit, 414, 1e-12, '3·S');
  rel(r.shell.screen.ratio, 38.24501550410229 / 414, 1e-9, 'shell estimate ÷ 3·S');
  assert.equal(r.shell.screen.pass, true);
  const hot = runSkirtCase({ ...DEFAULT_SKIRT_CASE, design: { topC: 400, ambientC: 25, S: 20 } });
  assert.equal(hot.shell.screen.pass, false, 'a hot skirt with a low S fails the screen');
  ok(`7 the 3·S screen: none when S is blank; S 138 MPa gives 3·S 414 and the shell estimate at ${r.shell.screen.ratio.toFixed(3)} of it`);
}

// 8. The sketch and the record.
{
  const c = normalizeSkirtCase({ ...DEFAULT_SKIRT_CASE, design: { ...DEFAULT_SKIRT_CASE.design, S: 138 } });
  const at = { generatedAt: new Date(0) };
  const html = buildSkirtRecordHtml(c, at);
  assert.equal(html, buildSkirtRecordHtml(c, at), 'the same case and date give the same page');
  for (const t of ['h 3250 mm', 'skirt t 18 mm', 'Ri 1000 mm', 'T 80 °C at the top', 'air Ta 25 °C, K 1']) assert.ok(html.includes(t), `the sketch shows "${t}"`);
  for (const t of ['34.90 °C', '0.370 mm', '38.2 MPa', '38.2 / 414.0 = 0.092', 'Placeholder (not from a code table)', 'Skirt fully insulated (K = 1)']) assert.ok(html.includes(t), `the record gives "${t}"`);
  assert.ok(skirtSketchSvg(withSkirtInput(c, 'skirt.height', '')).includes('h ? mm'), 'a blank reads ?');
  const blank = buildSkirtRecordHtml(withSkirtInput(c, 'skirt.height', ''), at);
  assert.ok(blank.includes('Input required: Skirt height h.') && !/undefined|NaN/u.test(html + blank));
  ok('8 the sketch and the record: the case\'s own values, each input\'s source, repeatable, a blank asked for');
}

console.log(`vessel skirt hand check: ${checks}/8 PASS`);
