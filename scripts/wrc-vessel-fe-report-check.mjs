/**
 * Phase 7, step 7.3: the shell-FE comparison for every attachment as a report chapter
 * (src/app/wrc/vessel-fe-report.js), in the vessel report and in the project report's Part B.
 *  1. No FE solved on the current inputs: no chapter, and the vessel report is exactly as before.
 *  2. With FE results, everything before the chapter is byte-identical (FE never changes the WRC 537 report).
 *  3. The chapter states the model's limits (KI-10), the coverage, and a row for every run: solved (FE, WRC, FE / WRC),
 *     not solved, or cannot be run with the reason.
 *  4. A result kept for inputs that have since changed is not reported: the run shows as not solved.
 *  5. The project report: Part B is the chapter when runs are solved, Part A has no FE in it, and the single
 *     cross-check alone still gives the Phase 6 Part B.
 *  6. US units: the chapter's stresses are in psi.
 *  7. A real FE run (N2 of the example vessel): the FE field drawn on the unrolled shell, and the 8-point table.
 */
import assert from 'node:assert/strict';
import { crossCheckWrc537 } from '../src/app/lafea/nozzle-shell.js';
import { buildProjectReportHtml } from '../src/app/project/project-report.js';
import { FE_MODEL_LIMITS, FE_REPORT_TITLE, vesselFeChapterHtml, vesselFeReportRuns } from '../src/app/wrc/vessel-fe-report.js';
import { feComparison, feOptionsFor, vesselFeRuns } from '../src/app/wrc/vessel-fe.js';
import { EXAMPLE_VESSELS, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';
import { fmt } from '../src/app/wrc/wrc-calc.js';
import { MPA_PER_PSI } from '../src/app/wrc/wrc-units.js';

let passed = 0;
const ok = async (name, fn) => { await fn(); passed += 1; console.log(`  PASS ${name}`); };
const at = new Date('2026-12-03T00:00:00Z');
const vessel = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const esc = (s) => s.replace(/&/gu, '&amp;').replace(/'/gu, '&#39;').replace(/"/gu, '&quot;');
const part = (html, id) => {
  const start = html.indexOf(`<section class="part" data-project-part="${id}">`);
  if (start < 0) return '';
  const next = html.indexOf('<section class="part" data-project-part=', start + 1);
  return html.slice(start, next > 0 ? next : html.indexOf('</body>', start));
};
const chapterOf = (html) => html.match(/<section class="fe-chapter" data-role="vessel-fe-chapter">[\s\S]*?<\/section>/u)?.[0] ?? '';

// A synthetic FE result in the shape crossCheckWrc537 returns (no field: only the table and its placement are checked).
const POINTS = ['Au', 'Al', 'Bu', 'Bl', 'Cu', 'Cl', 'Du', 'Dl'];
const synthetic = (fe) => ({
  rows: POINTS.map((location) => ({ location, fe: location === 'Cu' ? fe : fe / 2, feCircumferential: 1, feLongitudinal: 2, feShear: 3 })),
  feGoverning: { location: 'Cu', fe }, mesh: { nodeCount: 100, dofs: 600 }, lengthAssumed: false, geometry: {}, edgePeak: null, field: null, rectangular: false, milliseconds: 1000,
});

const { runs, skipped } = vesselFeRuns(vessel);
const results = new Map([[runs[0].key, synthetic(61.25)], [runs[2].key, synthetic(48.5)]]);

await ok('no FE solved on the current inputs: no chapter, and the vessel report is as before', () => {
  assert.equal(vesselFeChapterHtml(vessel, new Map()), null);
  assert.equal(vesselFeChapterHtml(vessel, null), null);
  const before = buildVesselReportHtml(vessel, { generatedAt: at, appVersion: 't' });
  assert.equal(buildVesselReportHtml(vessel, { generatedAt: at, appVersion: 't', feResults: new Map() }), before);
  assert.doesNotMatch(before, /vessel-fe-chapter/u);
});

await ok('with FE results, everything outside the chapter is byte-identical', () => {
  const before = buildVesselReportHtml(vessel, { generatedAt: at, appVersion: 't' });
  const after = buildVesselReportHtml(vessel, { generatedAt: at, appVersion: 't', feResults: results });
  const chapter = chapterOf(after);
  assert.ok(chapter, 'the chapter is there');
  assert.equal(after.replace(`${chapter}\n`, ''), before, 'the report without the chapter is the report without FE, byte for byte');
  // The single cross-check's run is in the chapter, so it is not repeated in its attachment's section.
  const single = { index: runs[0].index, caseName: runs[0].caseName, reference: runs[0].reference, result: results.get(runs[0].key) };
  const both = buildVesselReportHtml(vessel, { generatedAt: at, appVersion: 't', fe: single, feResults: results });
  assert.equal(both, after);
  assert.match(buildVesselReportHtml(vessel, { generatedAt: at, appVersion: 't', fe: single }), /Shell FE cross-check \(LAFEA shell solver\)/u, 'without the chapter it stays in the section');
  assert.match(after, new RegExp(`<h2>${4 + vessel.attachments.length}\\. ${esc(FE_REPORT_TITLE).replace(/[()]/gu, '\\$&')}</h2>`, 'u'), 'numbered after the attachments');
  assert.ok(after.indexOf(chapter) > after.lastIndexOf('data-attachment-section='), 'after the last attachment');
});

await ok('the chapter: the limits, the coverage, and every run', () => {
  const html = vesselFeChapterHtml(vessel, results, { number: '7' });
  for (const t of FE_MODEL_LIMITS) assert.ok(html.includes(esc(t)), `limit stated: ${t.slice(0, 40)}…`);
  assert.match(html, new RegExp(`<b>2 of ${runs.length} FE runs solved on the current inputs\\.</b>`, 'u'));
  const states = [...html.matchAll(/data-fe-run="(\d+):(\d+)" data-fe-state="(\w+)"/gu)].map((m) => `${m[1]}:${m[2]}:${m[3]}`);
  assert.equal(states.length, runs.length + skipped.length);
  assert.ok(states.includes(`${runs[0].index}:${runs[0].caseIndex}:done`));
  assert.ok(states.includes(`${runs[1].index}:${runs[1].caseIndex}:none`));
  skipped.forEach((s) => assert.ok(states.includes(`${s.index}:${s.caseIndex}:skipped`)));
  const c = feComparison(runs[0], results.get(runs[0].key));
  const row = html.match(new RegExp(`<tr data-fe-run="${runs[0].index}:${runs[0].caseIndex}" data-fe-state="done">[\\s\\S]*?</tr>`, 'u'))[0];
  assert.match(row, /61\.25 <small>Cu<\/small>/u);
  if (c.ratio !== null) assert.ok(row.includes(`>${fmt(c.ratio, 2)}<`), 'FE / WRC');
  assert.equal([...html.matchAll(/data-fe-detail="/gu)].length, 2, 'an 8-point table for each solved run');
  assert.doesNotMatch(html, /class="contour"/u, 'no per-run contour: the unrolled drawing shows the field');
  assert.match(html, /<h3>7\.1\. [^<]*: shell FE (against WRC 537|result)<\/h3>/u);
});

await ok('a result kept for inputs that have changed is not reported', () => {
  const changed = normalizeVessel({
    ...vessel,
    attachments: vessel.attachments.map((a, i) => (i === runs[0].index
      ? { ...a, loadCases: a.loadCases.map((lc, k) => (k === runs[0].caseIndex ? { ...lc, loads: { ...lc.loads, P: Number(lc.loads.P || 0) + 1000 } } : lc)) }
      : a)),
  });
  const r = vesselFeReportRuns(changed, results);
  assert.equal(r.solved.length, 1, 'only the unchanged run is reported');
  assert.ok(r.unsolved.some((u) => u.index === runs[0].index && u.caseIndex === runs[0].caseIndex));
});

await ok('the project report: Part B is the chapter, Part A has no FE in it', () => {
  const html = buildProjectReportHtml({ vessel, feResults: results, generatedAt: at, appVersion: 't' });
  assert.match(part(html, 'B'), /data-role="vessel-fe-chapter"/u);
  assert.match(part(html, 'B'), /<h2>B\.1\. /u);
  assert.match(part(html, 'B'), /data-role="fe-limits"/u);
  assert.doesNotMatch(part(html, 'A'), /vessel-fe-chapter|Shell FE|61\.25|48\.5/u);
  assert.match(html, /<li>Part B\. Finite elements: shell-FE cross-check<\/li>/u);
  const none = buildProjectReportHtml({ vessel, feResults: new Map(), generatedAt: at });
  assert.equal(part(none, 'B'), '');
});

await ok('US units: the chapter\'s stresses are in psi', () => {
  const us = normalizeVessel({ ...vessel, shell: { ...vessel.shell, units: 'US' } });
  const usRuns = vesselFeRuns(us).runs;
  assert.equal(usRuns[0].key, runs[0].key, 'the same FE run in either units');
  const html = vesselFeChapterHtml(us, results);
  assert.match(html, /Shell FE SI \(psi\)/u);
  const psi = Number(html.match(new RegExp(`data-fe-run="${runs[0].index}:${runs[0].caseIndex}" data-fe-state="done">(?:<td[^>]*>[\\s\\S]*?</td>){3}<td class="n">([\\d.,]+) <small>`, 'u'))[1].replace(/,/gu, ''));
  assert.ok(Math.abs(psi * MPA_PER_PSI - 61.25) < 0.5 * MPA_PER_PSI);
});

await ok('a real FE run (N2): the field on the unrolled shell and the 8-point table', () => {
  const [run] = vesselFeRuns(vessel, { only: 1 }).runs;
  const result = crossCheckWrc537(run.reference, { ...feOptionsFor(run.reference) });
  const html = vesselFeChapterHtml(vessel, new Map([[run.key, result]]), { number: 'B.1' });
  assert.match(html, /data-role="fe-report-map"/u);
  assert.match(html, /<g class="vmap vmap--fe" data-role="fe-map" clip-path="url\(#vunroll-fe-clip\)"/u);
  assert.match(html, /data-role="fe-map-legend"/u);
  assert.match(html, /FE shown for N2 /u);
  const detail = html.match(/<div data-fe-detail="1:0">[\s\S]*?<\/div>\n?(?=<div data-fe-detail|\n?<\/section>)/u)?.[0] ?? html;
  assert.equal([...detail.matchAll(/<tr(?: class="gov")?><td>(Au|Al|Bu|Bl|Cu|Cl|Du|Dl)<\/td>/gu)].length, 8);
  const c = feComparison(run, result);
  assert.ok(html.includes(`>${fmt(c.ratio, 2)}<`), 'FE / WRC in the table');
  console.log(`    N2: FE ${c.feSI.toFixed(2)} MPa at ${c.feLocation}, WRC ${c.wrcSI.toFixed(2)} MPa at ${c.wrcLocation}, FE / WRC ${c.ratio.toFixed(2)}; chapter ${(html.length / 1024).toFixed(0)} kB`);
});

console.log(`wrc-vessel-fe-report-check: ${passed} checks passed`);
