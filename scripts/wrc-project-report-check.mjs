/**
 * Phase 6 (PL-10): the project report (src/app/project/project-report.js) and the CSV tables
 * (src/app/project/csv-export.js).
 *  1. Part A is the WRC 537 vessel report as on its own: its summary table is identical, and it has no FE in it,
 *     even when an FE cross-check is passed in (FE goes to Part B only, as a ratio).
 *  2. Parts B and C appear only when there is something to report, and the cover says what is left out.
 *  3. Part C reports plate results only if they were solved on the current plate inputs.
 *  4. Each part sits under its own h1 (the embedded headings are one level down).
 *  5. CSV: the tables parse back to the calculator's numbers, in SI and in US units; quoting survives commas and
 *     quotes in names; refused cases are listed with their reason; the plate table matches the study.
 */
import assert from 'node:assert/strict';
import { buildProjectReportHtml } from '../src/app/project/project-report.js';
import { parseCsv, plateLevelsCsv, projectCsvFiles, stressesCsv, vesselSummaryCsv } from '../src/app/project/csv-export.js';
import { EXAMPLE_VESSELS, checkVessel, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { vesselReportContent } from '../src/app/wrc/vessel-report.js';
import { MPA_PER_PSI, MM_PER_IN } from '../src/app/wrc/wrc-units.js';

let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const at = new Date('2026-11-30T00:00:00Z');
const vessel = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const table = (html, role) => html.match(new RegExp(`<table data-role="${role}">[\\s\\S]*?</table>`, 'u'))?.[0];
/** One part's HTML: from its opening tag to the next part, or to the end of the body. */
const part = (html, id) => {
  const start = html.indexOf(`<section class="part" data-project-part="${id}">`);
  if (start < 0) return '';
  const next = html.indexOf('<section class="part" data-project-part=', start + 1);
  return html.slice(start, next > 0 ? next : html.indexOf('</body>', start));
};

// A shell-FE cross-check in the shape getCurrentFe() returns (synthetic numbers: only its placement is checked).
const POINTS = ['Au', 'Al', 'Bu', 'Bl', 'Cu', 'Cl', 'Du', 'Dl'];
const fe = {
  index: 0, caseName: 'Case 1',
  reference: { feMode: 'COMPARE', governing: { stressIntensity: 100, location: 'Au' }, rows: POINTS.map(() => ({ stressIntensity: 100 })), feLocation: null, reasons: [] },
  result: {
    rows: POINTS.map((location) => ({ location, fe: 87.5, feCircumferential: 50, feLongitudinal: 40, feShear: 5 })),
    feGoverning: { location: 'Au', fe: 87.5 }, mesh: { nodeCount: 1234, dofs: 7404 }, lengthAssumed: false, geometry: {}, edgePeak: null, field: null, rectangular: false,
  },
};
const plate = {
  title: 'Plate with a hole', units: 'SI', shape: 'HOLE', length: 400, height: 200, thickness: 10, holeDiameter: 20, elasticModulus: 200000, poissonRatio: 0.3, meshSize: 40, probe: null,
  edges: { LEFT: { support: 'FIXED', normal: 0, shear: 0 }, RIGHT: { support: 'FREE', normal: 100, shear: 0 }, BOTTOM: { support: 'FREE', normal: 0, shear: 0 }, TOP: { support: 'FREE', normal: 0, shear: 0 } },
};
const plateResult = {
  input: plate,
  summary: {
    status: 'CURRENT_PASS', classification: 'MONOTONIC', resultReady: true, quantityId: 'DISPLACEMENT_MAGNITUDE', units: 'mm',
    levels: [{ h: 40, value: 0.2101 }, { h: 20, value: 0.21032 }, { h: 10, value: 0.210345 }], fineValue: 0.210345,
    peak: { coarse: 300, fine: 304.7, x: 200, y: 110 }, nominalStress: 100, kt: 3.047, referenceKt: 3.025, ktDifferencePercent: 0.727,
  },
};

ok('Part A is the vessel report as on its own, with no FE in it', () => {
  const html = buildProjectReportHtml({ vessel, fe, plate, plateResult, generatedAt: at, appVersion: 't' });
  const alone = vesselReportContent(vessel, { generatedAt: at, appVersion: 't' }).content;
  assert.ok(table(alone, 'vessel-summary'));
  assert.equal(table(part(html, 'A'), 'vessel-summary'), table(alone, 'vessel-summary'));
  assert.equal(/Shell FE|FE \/ WRC|87\.5/u.test(part(html, 'A')), false, 'no FE number or FE section in Part A');
  assert.match(part(html, 'B'), /FE \/ WRC/u);
  assert.match(part(html, 'B'), /not a pass\/fail/u);
});

ok('Parts B and C only when there is something to report; the cover says what is left out', () => {
  const bare = buildProjectReportHtml({ vessel, generatedAt: at });
  assert.equal(part(bare, 'B'), '');
  assert.equal(part(bare, 'C'), '');
  assert.match(bare, /Part B, the shell-FE cross-check: not run on the current inputs, so not included\./u);
  assert.match(bare, /Part C, the LAFEA plate: the plate form is not used in this project\./u);
  assert.match(bare, /data-role="project-separation"/u);
  const full = buildProjectReportHtml({ vessel, fe, plate, plateResult, generatedAt: at });
  for (const id of ['A', 'B', 'C']) assert.ok(part(full, id), `Part ${id}`);
});

ok('Part C: results only when solved on the current plate inputs', () => {
  const solved = part(buildProjectReportHtml({ vessel, plate, plateResult, generatedAt: at }), 'C');
  assert.match(solved, /data-role="plate-levels"/u);
  assert.match(solved, /Kt = σmax \/ σnominal = 304\.70 \/ 100\.00 MPa = 3\.047/u);
  assert.match(solved, /Convergence passed/u);
  const changed = part(buildProjectReportHtml({ vessel, plate: { ...plate, holeDiameter: 30 }, plateResult, generatedAt: at }), 'C');
  assert.match(changed, /data-role="plate-not-solved"/u);
  assert.equal(/plate-levels/u.test(changed), false);
  assert.match(changed, /data-role="plate-inputs"/u);
});

ok('each part sits under its own h1', () => {
  const html = buildProjectReportHtml({ vessel, fe, plate, plateResult, generatedAt: at });
  const h1 = [...html.matchAll(/<h1>([^<]*)<\/h1>/gu)].map((m) => m[1]);
  assert.deepEqual(h1.slice(1), ['Part A. Empirical: WRC 537 local stress', 'Part B. Finite elements: shell-FE cross-check', 'Part C. Finite elements: LAFEA plate']);
  assert.match(h1[0], /^Project report: /u);
});

ok('CSV: the tables parse back to the calculator\'s numbers, in SI and US units', () => {
  const check = checkVessel(vessel);
  const summary = parseCsv(vesselSummaryCsv(vessel));
  assert.equal(summary.length, 1 + vessel.attachments.length);
  assert.deepEqual(summary[0].slice(0, 5), ['Attachment', 'Method', 'Along (mm)', 'Around (deg)', 'Governing SI (MPa)']);
  check.rows.forEach((row, i) => {
    if (row.governing) assert.ok(Math.abs(Number(summary[i + 1][4]) - row.governing.stressIntensity) <= 1e-5 * row.governing.stressIntensity);
  });
  const stresses = parseCsv(stressesCsv(vessel));
  const expected = check.rows.reduce((n, row) => n + row.batch.cases.reduce((m, c) => m + (c.result.ok ? 8 * c.result.locations.length : 1), 0), 0);
  assert.equal(stresses.length - 1, expected);
  const first = check.rows.find((r) => r.batch.cases[0].result.ok);
  const p = first.batch.cases[0].result.locations[0].result.rows[0];
  const csvRow = stresses.find((r) => r[0] === (first.input.attachmentName || '#1') && r[3] === p.location);
  assert.ok(Math.abs(Number(csvRow[8]) - p.stressIntensity) <= 1e-5 * Math.abs(p.stressIntensity));
  const us = normalizeVessel({ ...vessel, shell: { ...vessel.shell, units: 'US' } });
  const usRows = parseCsv(stressesCsv(us));
  assert.equal(usRows[0][8], 'Total SI (psi)');
  const usRow = usRows.find((r) => r[0] === csvRow[0] && r[3] === p.location && r[1] === csvRow[1] && r[2] === csvRow[2]);
  assert.ok(Math.abs(Number(usRow[8]) * MPA_PER_PSI - Number(csvRow[8])) <= 1e-4 * Math.abs(Number(csvRow[8])));
  const usSummary = parseCsv(vesselSummaryCsv(us));
  assert.equal(usSummary[0][2], 'Along (in)');
  assert.ok(Math.abs(Number(usSummary[1][2]) * MM_PER_IN - Number(summary[1][2])) <= 1e-3);
});

ok('CSV: quoting, refused cases and the plate table', () => {
  const named = normalizeVessel({ ...vessel, attachments: vessel.attachments.map((a, i) => (i === 0 ? { ...a, attachmentName: 'N1, "inlet"' } : a)) });
  assert.equal(parseCsv(vesselSummaryCsv(named))[1][0], 'N1, "inlet"');
  const refused = normalizeVessel({ ...vessel, attachments: vessel.attachments.map((a, i) => (i === 0 ? { ...a, attachmentOutsideDiameter: 5000 } : a)) });
  const rows = parseCsv(stressesCsv(refused));
  assert.ok(rows.some((r) => r[9]?.startsWith('not calculated: ')), 'a refused case is listed with its reason');
  const levels = parseCsv(plateLevelsCsv(plateResult));
  assert.deepEqual(levels[0], ['Mesh size h (mm)', 'Displacement (total) (mm)']);
  assert.deepEqual(levels.slice(1).map((r) => r.map(Number)), [[40, 0.2101], [20, 0.21032], [10, 0.210345]]);
  assert.equal(projectCsvFiles({ vessel, baseName: 'x' }).length, 2);
  assert.deepEqual(projectCsvFiles({ vessel, plateResult, baseName: 'x' }).map((f) => f.name), ['x-vessel-summary.csv', 'x-wrc537-stresses.csv', 'x-lafea-plate-convergence.csv']);
  assert.ok(vesselSummaryCsv(vessel).startsWith('﻿'), 'a byte-order mark for spreadsheet programs');
});

ok('Phase 8.3: Part C names the analysis; plane strain reports σz', () => {
  const stress = part(buildProjectReportHtml({ vessel, plate, plateResult, generatedAt: at }), 'C');
  assert.match(stress, /data-role="plate-formulation">Plane stress \(thin plate, σz = 0\)</u, 'a plate saved before 8.3 is plane stress');
  assert.equal(/plate-sigma-z/u.test(stress), false);
  const strainPlate = { ...plate, formulation: 'PLANE_STRAIN' };
  const strainResult = { input: strainPlate, summary: { ...plateResult.summary, formulation: 'PLANE_STRAIN', sigmaZ: { value: 92.206, x: 200, y: 110, atPeak: true } } };
  const strain = part(buildProjectReportHtml({ vessel, plate: strainPlate, plateResult: strainResult, generatedAt: at }), 'C');
  assert.match(strain, /data-role="plate-formulation">Plane strain \(thick or long body, εz = 0\)</u);
  assert.match(strain, /data-role="plate-sigma-z"><b>σz = ν\(σx \+ σy\) = 92\.21 MPa<\/b> at the hole-edge peak point/u);
  const notSolved = part(buildProjectReportHtml({ vessel, plate: strainPlate, plateResult, generatedAt: at }), 'C');
  assert.match(notSolved, /data-role="plate-not-solved"/u, 'a plane-stress result is not reported for a plane-strain plate');
});

console.log(`wrc project report and CSV: ${passed} checks passed`);
