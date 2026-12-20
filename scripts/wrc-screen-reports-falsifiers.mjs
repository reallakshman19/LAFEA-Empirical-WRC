/**
 * Falsifiers for scripts/wrc-screen-reports-check.mjs: each breaks a report of the pipe trunnion, bare pipe, branch
 * connection or vessel skirt screen, or what they share, in memory (scripts/lib/falsify.mjs); the check must fail.
 * The four coarse FE runs are solved once first and kept in a temporary file (scripts/lib/screen-report-fe.mjs):
 * the falsifiers break report code only, never a solver.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const SHARED = 'src/app/report-parts/screen-report.js';
const TRUNNION = 'src/app/trunnion/trunnion-report.js';
const BARE = 'src/app/barepipe/barepipe-report.js';
const BRANCH = 'src/app/branch/branch-report.js';
const SKIRT = 'src/app/skirt/skirt-report.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-screen-reports-check.mjs';
export const FALSIFIERS = [
  one('no line when the FE was not run', SHARED, 'fe.html ?? `<p data-role="report-fe-not-run">${esc(FE_NOT_RUN)}</p>`', "fe.html ?? ''"),
  one('the inputs without their sources', SHARED, "<td>${esc(sourceWords[sources[path]] ?? '—')}</td>", "<td>—</td>"),
  one('the inputs without their units', SHARED, '<td>${esc(unit)}</td><td>${esc(sourceWords', '<td></td><td>${esc(sourceWords'),
  one('the title not escaped', SHARED, '<h1>${esc(heading)}</h1>', '<h1>${heading}</h1>'),
  one('what is judgement left out', SHARED, "${listHtml('ul', judgement, 'report-judgement')}", ''),
  one('the limits left out', SHARED, "${limits.map((l) => `<h3>${esc(l.heading)}</h3>${listHtml('ol', l.items)}`).join('\\n')}", ''),
  one('trunnion: always PASS', TRUNNION, "k.pass ? 'PASS' : 'FAIL'", "'PASS'"),
  one('trunnion: the screen\'s verdict left out', TRUNNION, 'html: trunnionVerdictHtml(result) },', "html: '' },"),
  one('trunnion: SC shown as SL', TRUNNION, '<td>${f1(p.SL)}</td><td>${f1(p.SC)}</td>', '<td>${f1(p.SL)}</td><td>${f1(p.SL)}</td>'),
  one('trunnion: the FE never in the report', TRUNNION, 'feResults?.length && k.ok ? trunnionFeHtml(c, feResults) : null', 'null'),
  one('trunnion: the hand part changed by the FE', TRUNNION, '<h2>Hand checks</h2>\\n${trunnionHandHtml(result)}', '<h2>Hand checks</h2>\\n${trunnionHandHtml(result)}${feResults ? \'<p>FE run</p>\' : \'\'}'),
  one('trunnion: the pad\'s inputs left out', TRUNNION, 'fields: c.pad.on ? TRUNNION_FIELDS.pad : []', 'fields: []'),
  one('bare pipe: the workbook S shown as Kellogg\'s', BARE, '<td>${f2(h.S)}</td>', '<td>${f2(h.kellogg.S)}</td>'),
  one('bare pipe: always PASS', BARE, "h.pass ? 'PASS' : 'FAIL'", "'PASS'"),
  one('bare pipe: shell theory left out', BARE, '<h2>Shell theory for the same bearing</h2>\\n${barePipeShellHtml(result)}', ''),
  one('bare pipe: the FE never in the report', BARE, 'feResults?.length ? barePipeFeHtml(c, feResults) : null', 'null'),
  one('branch: A2 shown as A3', BRANCH, '<td>${f2(a.A2)} mm²</td>', '<td>${f2(a.A3)} mm²</td>'),
  one('branch: always PASS', BRANCH, "r.adequate ? 'PASS' : 'FAIL'", "'PASS'"),
  one('branch: the FE\'s k and C mixed up', BRANCH, '<td>${f2(last.branch.k[k])}</td>', '<td>${f2(last.branch.C[k])}</td>'),
  one('skirt: the 3·S screen turned round', SKIRT, "scr.pass ? 'WITHIN 3·S' : 'OVER 3·S'", "scr.pass ? 'OVER 3·S' : 'WITHIN 3·S'"),
  one('skirt: fin theory\'s growth in the workbook row', SKIRT, '<td>${f3(w.growthMm)} mm</td>', '<td>${f3(fin.growthMm)} mm</td>'),
  one('skirt: the FE drawn in the hand part', SKIRT, "${result.ok ? profileSvg(result, null) : ''}", "${result.ok ? profileSvg(result, feResults?.at(-1) ?? null) : ''}"),
  one('skirt: a blank wall reads as a result', SKIRT, "pass: !result.ok ? false : scr ? scr.pass : null", "pass: scr ? scr.pass : null"),
  one('the trunnion screen sends a stale FE', 'src/app/trunnion/trunnion-panel.js', 'run?.results.length && run.key === runKey() ? run.results : null', 'run?.results.length ? run.results : null'),
  one('the skirt screen draws its own hand table', 'src/app/skirt/skirt-panel.js', "$('[data-slot=\"hand\"]').innerHTML = skirtHandHtml(result);", "$('[data-slot=\"hand\"]').innerHTML = '';"),
];

if (isMain(import.meta.url)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-reports-'));
  process.env.SCREEN_REPORTS_FE_CACHE = path.join(dir, 'fe.bin');
  const { screenReportFeResults } = await import('./lib/screen-report-fe.mjs');
  screenReportFeResults();
  try { runFalsifiers(CHECK, FALSIFIERS); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
