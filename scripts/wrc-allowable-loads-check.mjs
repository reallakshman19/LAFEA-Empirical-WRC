/**
 * Step L2 (decision 24): allowable loads and what to change (src/app/wrc/allowable-loads.js).
 *
 * Checks, each against the unchanged calculator rather than against the search itself:
 *  1. With no pressure every stress is proportional to the loads, so the check's worst ratio at k × loads is
 *     k × the ratio at the loads, and the largest factor is 1 / ratio: the search must find that.
 *  2. With pressure the factor found passes and 0.02 % more fails; the premise holds: the worst ratio is convex
 *     in the factor (midpoints never above the chord, on a grid that crosses zero).
 *  3. Each load on its own: the value found passes and 0.02 % more fails, for every load and both signs; with no
 *     pressure it is 1 / the ratio of a unit load. Global loads on a nozzle turned to 45°: every limit, pasted as a
 *     load case through the loads paste (its own frame and conversion), gives a worst ratio of 1.
 *  4. Thickness to pass: the value found passes every load case and one step less fails, on one attachment and on
 *     the whole vessel (the shell is shared, so the worst attachment sets it); a vessel that passes says so; the step is 0.5 mm in SI and 1/16 in in US units (lengths are stored in mm either way).
 *  5. Every other answer: no loads, no allowable, the pressure alone failing, WRC 537 not covering the attachment.
 *  6. Nothing is changed: the input is the same afterwards.
 */
import assert from 'node:assert/strict';
import {
  WRC_LOAD_KEYS, loadDirections, loadLimits, scaleLimit, thicknessStep, thicknessToPass,
} from '../src/app/wrc/allowable-loads.js';
import { parseLoadsTable, planLoadsPaste } from '../src/app/wrc/loads-paste.js';
import { EXAMPLE_VESSELS, caseFor, checkVessel, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { calculateWrc537Cases, calculateWrcAttachment } from '../src/app/wrc/wrc-calc.js';

const two = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const caesar = normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL);
/** One attachment's load case as the calculator takes it, with the allowables and pressure given. */
const caseInput = (vessel, index, extra = {}, caseIndex = 0) => {
  const c = { ...caseFor(vessel, index), ...extra };
  const lc = c.loadCases[caseIndex];
  return { ...c, loads: lc.loads, ...(lc.loadType ? { loadType: lc.loadType } : {}) };
};
const times = (loads, k) => Object.fromEntries(WRC_LOAD_KEYS.map((key) => [key, k * (Number(loads?.[key]) || 0)]));
const ratioAt = (input, loads) => calculateWrcAttachment({ ...input, loads }).codeCheck.worst.ratio;
/** The promised precision, fixed here so a looser search cannot loosen the check. */
const TOL = 2e-4;
const OVER = 1 + TOL;
const close = (a, b, rel, what) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${what}: ${a} vs ${b}`);

// 1. No pressure: the factor is 1 / ratio, for each attachment of the worked vessel (round, round, rectangular).
for (const i of [0, 1, 2]) {
  const input = caseInput(two, i, { allowableS: 138 });
  const r1 = ratioAt(input, input.loads);
  close(ratioAt(input, times(input.loads, 3)), 3 * r1, 1e-9, `attachment ${i}: proportional`);
  const s = scaleLimit(input, input.loads);
  assert.equal(s.status, 'OK');
  close(s.ratio, r1, 1e-12, `attachment ${i}: ratio at 1`);
  close(s.factor, 1 / r1, TOL, `attachment ${i}: factor`);
  assert.ok(s.factor <= 1 / r1 * (1 + 1e-12), `attachment ${i}: the factor never overshoots`);
  assert.ok(typeof s.worst.label === 'string' && s.worst.ratio > 1, `attachment ${i}: the item that fails past the factor`);
}

// 2. With pressure: passes at the factor, fails just past it; the worst ratio is convex in the factor.
{
  const input = caseInput(caesar, 0, { allowableS: 138, designPressure: 1.2 }, 1);
  const s = scaleLimit(input, input.loads);
  assert.equal(s.status, 'OK');
  assert.ok(ratioAt(input, times(input.loads, s.factor)) <= 1, 'passes at the factor');
  assert.ok(ratioAt(input, times(input.loads, s.factor * OVER)) > 1, 'fails 0.02 % past the factor');
  assert.ok(ratioAt(input, times(input.loads, 0)) > 0, 'the pressure alone has a ratio');
  const ks = Array.from({ length: 41 }, (_, j) => -2 * s.factor + (j * s.factor) / 10);
  const f = ks.map((k) => ratioAt(input, times(input.loads, k)));
  for (let j = 1; j < ks.length - 1; j += 1) assert.ok(f[j] <= (f[j - 1] + f[j + 1]) / 2 + 1e-9, `convex at k = ${ks[j]}`);
}

// 3. Each load on its own, both signs; global loads through the loads paste.
{
  const free = caseInput(two, 0, { allowableS: 138 });
  for (const { key, plus, minus } of loadLimits(free, loadDirections(free))) {
    const unit = ratioAt(free, { [key]: 1 });
    for (const [side, sign] of [[plus, 1], [minus, -1]]) {
      assert.equal(side.status, 'OK', `${key} ${sign}`);
      close(side.value, 1 / unit, TOL, `${key} ${sign}: 1 / unit ratio`);
    }
  }
  const pressed = caseInput(caesar, 0, { allowableS: 138, designPressure: 1.2 });
  const dirs = loadDirections(pressed);
  assert.deepEqual(dirs.map((d) => d.key), WRC_LOAD_KEYS);
  for (const { key, plus, minus } of loadLimits(pressed, dirs)) {
    for (const [side, sign] of [[plus, 1], [minus, -1]]) {
      assert.equal(side.status, 'OK', `${key} ${sign}`);
      assert.ok(ratioAt(pressed, { [key]: sign * side.value }) <= 1, `${key} ${sign}: passes`);
      assert.ok(ratioAt(pressed, { [key]: sign * side.value * OVER }) > 1, `${key} ${sign}: fails just past`);
    }
  }
  // Global loads: N2 of the worked vessel turned to 45°, so each global load is a mix of two WRC loads. Every
  // limit, + and −, pasted as a load case of its own through the loads paste (its own frame and conversion).
  const turned = JSON.parse(JSON.stringify(two));
  turned.shell = { ...turned.shell, allowableS: 138, designPressure: 0.5 };
  turned.attachments[1].attachmentAngle = 45;
  const n2 = caseInput(normalizeVessel(turned), 1);
  const globalDirs = loadDirections(n2, 'GLOBAL');
  assert.deepEqual(globalDirs.map((d) => d.key), ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz']);
  const limits = loadLimits(n2, globalDirs);
  const lines = limits.flatMap(({ key, plus, minus }) => [[plus, 1], [minus, -1]].map(([side, sign]) => {
    assert.equal(side.status, 'OK', `global ${key} ${sign}`);
    const cells = globalDirs.map((d) => (d.key === key ? sign * side.value : 0));
    return ['N2', `${key} ${sign > 0 ? '+' : '-'}`, ...cells].join('\t');
  }));
  const table = ['Attachment\tCase\tFx\tFy\tFz\tMx\tMy\tMz', ...lines].join('\n');
  const p = planLoadsPaste(turned, parseLoadsTable(table), { forceUnit: n2.forceUnit, momentUnit: n2.momentUnit });
  assert.deepEqual(p.problems, []);
  const pastedCases = checkVessel(normalizeVessel(p.vessel)).rows[1].batch.cases.filter((c) => /^[FM][xyz] [+-]$/u.test(c.name));
  assert.equal(pastedCases.length, 12);
  for (const c of pastedCases) {
    const r = c.result.codeCheck.worst.ratio;
    assert.ok(r <= 1 && r >= 1 - TOL, `${c.name} at its limit, pasted in global axes: ratio ${r}`);
  }
}

// 4. Thickness to pass, in SI and in US units.
{
  // The check case's loads times 12, so its own 19 mm shell fails while the pressure alone passes.
  const base = caseFor(caesar, 0);
  const failing = { ...base, allowableS: 138, designPressure: 1.2, loadCases: base.loadCases.map((lc) => ({ ...lc, loads: times(lc.loads, 12) })) };
  const passVerdict = (input, field, value) => {
    const b = calculateWrc537Cases({ ...input, [field]: value });
    return b.allCalculated && b.codeCheck.pass;
  };
  assert.equal(passVerdict(failing, 'shellThickness', failing.shellThickness), false, 'the case fails as it is');
  const t = thicknessToPass(failing, 'shellThickness');
  assert.equal(t.status, 'FOUND');
  assert.equal(thicknessStep(failing), 0.5);
  assert.ok(passVerdict(failing, 'shellThickness', t.value), 'passes at the thickness found');
  assert.equal(passVerdict(failing, 'shellThickness', t.value - 0.5), false, 'fails one step less');
  assert.equal(t.value % 0.5, 0, 'on the 0.5 mm grid');
  const passing = { ...caseFor(two, 0), allowableS: 138 };
  assert.deepEqual(thicknessToPass(passing, 'shellThickness'), { status: 'PASSES' });
  assert.deepEqual(thicknessToPass({ ...caseFor(two, 0) }, 'shellThickness'), { status: 'NO_CHECK' });
  assert.equal(thicknessStep({ units: 'US' }), 1.5875, '1/16 in, in mm: lengths are stored in mm');
  const us = thicknessToPass({ ...failing, units: 'US' }, 'shellThickness');
  assert.equal(us.status, 'FOUND');
  assert.ok(Math.abs(us.value / 1.5875 - Math.round(us.value / 1.5875)) < 1e-9, 'on the 1/16 in grid');
  assert.ok(passVerdict(failing, 'shellThickness', us.value) && !passVerdict(failing, 'shellThickness', us.value - 1.5875), 'US: the first 1/16 in that passes');
  assert.equal(thicknessToPass({ ...failing, padThickness: '' }, 'padThickness').status, 'NONE', 'no pad, nothing to grow');
  // The shell is shared: with S = 20 MPa the lug needs more than N1, so the whole vessel needs the lug's thickness.
  const all = [0, 1, 2].map((i) => ({ ...caseFor(two, i), allowableS: 20, designPressure: 0.3 }));
  const own = all.map((input) => thicknessToPass(input, 'shellThickness'));
  const shell = thicknessToPass(all, 'shellThickness');
  assert.equal(shell.status, 'FOUND');
  assert.equal(shell.value, Math.max(...own.map((o) => o.value)), 'the vessel needs its worst attachment');
  assert.ok(own[0].value < shell.value, 'the first attachment alone would need less');
  assert.ok(all.every((input) => passVerdict(input, 'shellThickness', shell.value)), 'every attachment passes');
  assert.ok(!all.every((input) => passVerdict(input, 'shellThickness', shell.value - 0.5)), 'one step less, one fails');
}

// 5. Every other answer.
{
  const input = caseInput(two, 0, { allowableS: 138 });
  assert.equal(scaleLimit(input, { P: 0, Mc: 0 }).status, 'NO_LOADS');
  assert.equal(scaleLimit(caseInput(two, 0), input.loads).status, 'NO_CHECK');
  const burst = scaleLimit({ ...input, designPressure: 40 }, input.loads);
  assert.equal(burst.status, 'PRESSURE_FAILS');
  assert.ok(burst.worst.ratio > 1);
  const big = scaleLimit({ ...input, attachmentOutsideDiameter: 1200 }, input.loads);
  assert.equal(big.status, 'BLOCKED');
  assert.ok(big.reasons.length > 0);
  const sides = loadLimits({ ...input, attachmentOutsideDiameter: 1200 }, loadDirections(input).slice(0, 1))[0];
  assert.equal(sides.plus.status, 'BLOCKED');
  assert.equal(sides.plus.value, undefined);
}

// 6. Nothing is changed.
{
  const input = caseInput(caesar, 0, { allowableS: 138, designPressure: 1.2 });
  const before = JSON.stringify(input);
  scaleLimit(input, input.loads);
  loadLimits(input, loadDirections(input, 'GLOBAL'));
  thicknessToPass(input, 'shellThickness');
  assert.equal(JSON.stringify(input), before);
}

console.log('PASS wrc-allowable-loads-check: factor = 1/ratio with no pressure, pass/fail either side with pressure, convex premise, single loads (WRC and global through the paste), thickness to pass, refusals, input unchanged');
