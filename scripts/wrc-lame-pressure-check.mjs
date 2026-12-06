/**
 * Step E2: checks the "Pressure stress" choice: thin shell (the default) or thick wall (Lamé) at each surface.
 *
 *  1. Closed form: the module's Lamé stresses equal the textbook constants form, worked out here separately
 *     (cylinder σθ = A + B/r², σr = A − B/r²; sphere σt = A + B/(2r³), σr = A − B/r³), with σr = −p inside and
 *     0 outside, and the through-thickness mean hoop stress p·ri/T (equilibrium, by numerical integration).
 *  2. Thin-wall limit: at Rm/T = 10,000 Lamé equals the membrane value at both surfaces to 0.1% (the first-order
 *     difference is about 1.5·T/Rm).
 *  3. The default: DEFAULT_CASE says THIN, and a case with no field (an old file) gives exactly the THIN result;
 *     with no pressure, LAME changes nothing (the frozen γ = 5 Au = 72.67 MPa and sphere Au = 47.746652 MPa).
 *  4. The calculator, cylinder and sphere: with LAME each point gets its own surface's Lamé stress on top of the
 *     same load stresses; the membrane-only value (PL) and Pm stay the thin-shell ones; the warning says Lamé and
 *     that σr is not added. The pad case's two locations each use their own wall.
 *  5. Files and reports: the choice is a shell key (shared by all attachments, kept through the vessel file and
 *     the project file); the reports are byte-identical for THIN with or without the field, and show the Lamé
 *     rows for LAME; US units give the same stresses.
 */
import assert from 'node:assert/strict';
import {
  DEFAULT_CASE, EXAMPLE_CASES, WRC_PRESSURE_METHODS, calculateWrc537, calculateWrcAttachment,
} from '../src/app/wrc/wrc-calc.js';
import { lameCylinder, lameSphere, pressureMethod, wrcPressureStress } from '../src/app/wrc/wrc-pressure.js';
import { SHELL_KEYS, caseFor, normalizeVessel, splitCase, vesselFile, vesselFromCase, vesselFromFile } from '../src/app/wrc/vessel-model.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';
import { calculateWrc537Cases } from '../src/app/wrc/wrc-calc.js';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`  ok  ${name}`); };
const close = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${label}: ${a} vs ${b}`);
const at = new Date('2026-12-06T00:00:00Z');

// 1. Closed form --------------------------------------------------------------------------------------------------
check('Lamé against the constants form, both shells', () => {
  for (const [p, Rm, T] of [[10, 110, 20], [3.5, 500, 60], [25, 80, 40]]) {
    const ri = Rm - T / 2;
    const ro = Rm + T / 2;
    // Cylinder: A = p·ri²/(ro² − ri²), B = p·ri²·ro²/(ro² − ri²).
    const A = p * ri * ri / (ro * ro - ri * ri);
    const B = A * ro * ro;
    const c = lameCylinder(p, Rm, T);
    close(c.inside.hoop, A + B / (ri * ri), 1e-12, 'cyl hoop inside');
    close(c.outside.hoop, A + B / (ro * ro), 1e-12, 'cyl hoop outside');
    close(c.inside.radial, A - B / (ri * ri), 1e-12, 'cyl radial inside = A − B/ri²');
    close(c.inside.radial, -p, 1e-12, 'cyl radial inside = −p');
    close(A - B / (ro * ro), 0, 1e-12, 'cyl radial outside = 0');
    close(c.outside.axial, A, 1e-12, 'cyl axial = A');
    // Equilibrium: the mean hoop stress through the wall is p·ri/T.
    const n = 20000;
    let sum = 0;
    for (let k = 0; k < n; k += 1) { const r = ri + (k + 0.5) * T / n; sum += A + B / (r * r); }
    close(sum / n, p * ri / T, 1e-7, 'cyl mean hoop = p·ri/T');
    // Sphere: A = p·ri³/(ro³ − ri³), B = p·ri³·ro³/(ro³ − ri³).
    const As = p * ri ** 3 / (ro ** 3 - ri ** 3);
    const Bs = As * ro ** 3;
    const s = lameSphere(p, Rm, T);
    close(s.inside.tangential, As + Bs / (2 * ri ** 3), 1e-12, 'sph σt inside');
    close(s.outside.tangential, As + Bs / (2 * ro ** 3), 1e-12, 'sph σt outside');
    close(As - Bs / ri ** 3, -p, 1e-12, 'sph σr inside = −p');
    close(As - Bs / ro ** 3, 0, 1e-12, 'sph σr outside = 0');
    // Equilibrium of a half sphere: ∫σt·r dr over the wall = p·ri²/2.
    let m = 0;
    for (let k = 0; k < n; k += 1) { const r = ri + (k + 0.5) * T / n; m += (As + Bs / (2 * r ** 3)) * r * (T / n); }
    close(m, p * ri * ri / 2, 1e-7, 'sph equilibrium');
  }
});

// 2. Thin-wall limit ----------------------------------------------------------------------------------------------
check('thin-wall limit (Rm/T = 10,000) equals the membrane value', () => {
  const p = 2;
  const Rm = 100000;
  const T = 10;
  const c = wrcPressureStress({ pressure: p, Rm, T, method: 'LAME' });
  for (const side of ['outside', 'inside']) {
    close(c[side].circumferential, p * Rm / T, 1e-3, `cyl hoop ${side}`);
    close(c[side].longitudinal, p * Rm / (2 * T), 1e-3, `cyl axial ${side}`);
  }
  const s = wrcPressureStress({ pressure: p, Rm, T, sphere: true, method: 'LAME' });
  for (const side of ['outside', 'inside']) close(s[side].circumferential, p * Rm / (2 * T), 1e-3, `sph ${side}`);
  // And on a thick wall, Lamé is above the membrane value inside and below it outside.
  const thick = wrcPressureStress({ pressure: p, Rm: 110, T: 20, method: 'LAME' });
  assert.ok(thick.inside.circumferential > thick.circumferential && thick.outside.circumferential < thick.circumferential);
});

// 3. The default ----------------------------------------------------------------------------------------------------
const gamma5 = { ...DEFAULT_CASE, ...EXAMPLE_CASES.GAMMA5_ORACLE };
const sphereNozzle = { ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE };
const strip = (r) => JSON.stringify({ rows: r.rows, governing: r.governing, codeCheck: r.codeCheck, warnings: r.warnings });

check('the default is THIN, and an old case (no field) gives exactly the THIN result', () => {
  assert.equal(DEFAULT_CASE.pressureStressMethod, 'THIN');
  assert.equal(pressureMethod({}), 'THIN');
  assert.equal(pressureMethod({ pressureStressMethod: 'anything' }), 'THIN');
  assert.deepEqual(Object.keys(WRC_PRESSURE_METHODS), ['THIN', 'LAME']);
  for (const base of [gamma5, sphereNozzle, { ...DEFAULT_CASE, ...EXAMPLE_CASES.PAD_36IN }]) {
    const withP = { ...base, designPressure: 4, allowableS: 138 };
    const old = { ...withP };
    delete old.pressureStressMethod;
    assert.equal(strip(calculateWrc537(old)), strip(calculateWrc537({ ...withP, pressureStressMethod: 'THIN' })), base.title);
  }
});

check('with no pressure LAME changes nothing (frozen Au values)', () => {
  const thin = calculateWrc537(gamma5);
  const lame = calculateWrc537({ ...gamma5, pressureStressMethod: 'LAME' });
  assert.equal(strip(lame), strip(thin));
  close(thin.rows.find((r) => r.location === 'Au').stressIntensity, 72.67, 5e-5, 'γ = 5 Au');
  const s = calculateWrc537({ ...sphereNozzle, pressureStressMethod: 'LAME' });
  close(s.rows.find((r) => r.location === 'Au').stressIntensity, 47.746652, 1e-8, 'sphere Au');
});

// 4. The calculator -------------------------------------------------------------------------------------------------
check('cylinder: each point gets its own surface\'s Lamé stress; PL and Pm unchanged', () => {
  const p = 10;
  const base = { ...gamma5, designPressure: p, allowableS: 200 };
  const none = calculateWrc537({ ...base, designPressure: 0 });
  const thin = calculateWrc537(base);
  const lame = calculateWrc537({ ...base, pressureStressMethod: 'LAME' });
  assert.ok(lame.ok && thin.ok);
  const g = lame.geometry;
  const l = lameCylinder(p, g.Rm, g.T);
  assert.equal(lame.pressureStress.method, 'LAME');
  lame.rows.forEach((row, i) => {
    const side = row.location.endsWith('l') ? l.inside : l.outside;
    close(row.circumferential - none.rows[i].circumferential, side.hoop, 1e-12, `${row.location} hoop`);
    close(row.longitudinal - none.rows[i].longitudinal, side.axial, 1e-12, `${row.location} axial`);
    assert.equal(row.shear, none.rows[i].shear);
    assert.equal(row.membraneIntensity, thin.rows[i].membraneIntensity, `${row.location} PL unchanged`);
  });
  // The inside points carry more pressure stress than the thin-shell value, the outside points less.
  assert.ok(l.inside.hoop > p * g.Rm / g.T && l.outside.hoop < p * g.Rm / g.T);
  const pm = (r) => r.codeCheck.items.find((x) => x.id === 'PM').value;
  const pl = (r) => r.codeCheck.items.find((x) => x.id === 'PL').value;
  assert.equal(pm(lame), pm(thin));
  assert.equal(pl(lame), pl(thin));
  const w = lame.warnings.find((x) => x.startsWith('Pressure'));
  assert.match(w, /thick-wall \(Lamé\)/);
  assert.match(w, /radial stress, −p = -10\.00 MPa .* is not added/);
  assert.match(w, /PL and Pm still use the thin-shell membrane stress/);
  assert.match(thin.warnings.find((x) => x.startsWith('Pressure')), /adds thin-shell membrane stress p·Rm\/T/);
});

check('sphere and head: Lamé in both directions at each surface; PL and Pm unchanged', () => {
  for (const ex of [sphereNozzle, { ...DEFAULT_CASE, ...EXAMPLE_CASES.HEAD_TRUNNION }]) {
    const p = 3;
    const base = { ...ex, designPressure: p, allowableS: 150 };
    const none = calculateWrc537({ ...base, designPressure: 0 });
    const thin = calculateWrc537(base);
    const lame = calculateWrc537({ ...base, pressureStressMethod: 'LAME' });
    assert.ok(lame.ok, ex.title);
    const g = lame.geometry;
    const l = lameSphere(p, g.Rm, g.T);
    lame.rows.forEach((row, i) => {
      const side = row.location.endsWith('l') ? l.inside : l.outside;
      close(row.radial - none.rows[i].radial, side.tangential, 1e-12, `${ex.title} ${row.location} σx`);
      close(row.tangential - none.rows[i].tangential, side.tangential, 1e-12, `${ex.title} ${row.location} σy`);
      assert.equal(row.membraneIntensity, thin.rows[i].membraneIntensity);
    });
    const item = (r, id) => r.codeCheck.items.find((x) => x.id === id).value;
    assert.equal(item(lame, 'PM'), item(thin, 'PM'));
    assert.match(lame.warnings.find((x) => x.startsWith('Pressure')), /thick-wall \(Lamé\) stress of a sphere at each surface/);
  }
});

check('a pad: each location uses its own wall', () => {
  const pad = { ...DEFAULT_CASE, ...EXAMPLE_CASES.PAD_36IN, pressureStressMethod: 'LAME' };
  const run = calculateWrcAttachment(pad);
  const locations = run.locations ?? [];
  assert.equal(locations.length, 2);
  for (const loc of locations) {
    const r = loc.result;
    assert.ok(r.ok, loc.id);
    const l = lameCylinder(pad.designPressure, r.geometry.Rm, r.geometry.T);
    close(r.pressureStress.inside.circumferential, l.inside.hoop, 1e-12, `${loc.id} inside`);
    close(r.pressureStress.outside.circumferential, l.outside.hoop, 1e-12, `${loc.id} outside`);
  }
  assert.notEqual(locations[0].result.geometry.T, locations[1].result.geometry.T);
});

// 5. Files and reports ----------------------------------------------------------------------------------------------
check('a shell key, kept through the vessel file; an old file opens as THIN', () => {
  assert.ok(SHELL_KEYS.includes('pressureStressMethod'));
  const vessel = vesselFromCase({ ...DEFAULT_CASE, ...EXAMPLE_CASES.PAD_36IN, pressureStressMethod: 'LAME' });
  assert.equal(vessel.shell.pressureStressMethod, 'LAME');
  assert.equal(splitCase(caseFor(vessel, 0)).shell.pressureStressMethod, 'LAME');
  const reopened = vesselFromFile(JSON.parse(JSON.stringify(vesselFile(vessel))));
  assert.equal(caseFor(reopened, 0).pressureStressMethod, 'LAME');
  const old = JSON.parse(JSON.stringify(vesselFile(vessel)));
  delete old.vessel.shell.pressureStressMethod;
  const oldVessel = normalizeVessel(old.vessel);
  assert.equal(pressureMethod(caseFor(oldVessel, 0)), 'THIN');
});

check('reports: THIN is byte-identical with or without the field; LAME shows the Lamé rows', () => {
  const base = { ...DEFAULT_CASE, ...EXAMPLE_CASES.PAD_36IN };
  const old = { ...base };
  delete old.pressureStressMethod;
  const html = (c) => buildWrcReportHtml(calculateWrc537Cases(c), { generatedAt: at });
  assert.equal(html(old), html(base));
  const lame = html({ ...base, pressureStressMethod: 'LAME' });
  assert.match(lame, /Pressure stress: Thick wall \(Lamé\), at each surface/);
  assert.equal((lame.match(/Thick-wall \(Lamé\) pressure stress added, hoop/g) ?? []).length, 2, 'one row per location');
  const sph = buildWrcReportHtml(calculateWrc537Cases({ ...sphereNozzle, designPressure: 2, pressureStressMethod: 'LAME' }), { generatedAt: at });
  assert.match(sph, /Thick-wall \(Lamé\) pressure stress added, outside points \/ inside points \(both directions\)/);
  const vThin = buildVesselReportHtml(vesselFromCase(base), { generatedAt: at });
  const vOld = buildVesselReportHtml(vesselFromCase(old), { generatedAt: at });
  assert.equal(vOld, vThin);
  assert.match(buildVesselReportHtml(vesselFromCase({ ...base, pressureStressMethod: 'LAME' }), { generatedAt: at }), /Pressure stress: thick wall \(Lamé\)/);
});

check('US units: the same stresses; the note in psi', () => {
  const base = { ...gamma5, designPressure: 10, pressureStressMethod: 'LAME' };
  const si = calculateWrc537(base);
  const us = calculateWrc537({ ...base, units: 'US' });
  assert.deepEqual(us.rows, si.rows);
  assert.match(us.warnings.find((x) => x.startsWith('Pressure')), /psi/);
});

console.log(`wrc Lamé pressure: ${passed} checks passed`);
