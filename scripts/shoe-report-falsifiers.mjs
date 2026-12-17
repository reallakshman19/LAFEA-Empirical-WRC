/**
 * Decision 25, batch 6c: falsifiers for scripts/shoe-report-check.mjs (SHOE-B6-AC2). Each breaks the pipe-shoe report
 * in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const REPORT = 'src/app/shoe/shoe-report.js';

export const CHECK = 'scripts/shoe-report-check.mjs';
export const FALSIFIERS = [
  { name: 'SC shown as SL', covers: ['SHOE-B6-AC2'],
    mutations: [{ file: REPORT, find: '<td class="n">${fmt(p.SL, 1)}</td><td class="n">${fmt(p.SC, 1)}</td><td>${verdict(p.ratioSL)}</td>', replace: '<td class="n">${fmt(p.SL, 1)}</td><td class="n">${fmt(p.SL, 1)}</td><td>${verdict(p.ratioSL)}</td>' }] },
  { name: 'the weld ratio against the pipe allowable', covers: ['SHOE-B6-AC2'],
    mutations: [{ file: REPORT, find: '${result.cases.map((x) => caseHtml(x, Number(c.materials.shoeS))).join(\'\\n\')}', replace: '${result.cases.map((x) => caseHtml(x, Number(c.materials.Sh))).join(\'\\n\')}' }] },
  { name: 'only the first load case reported', covers: ['SHOE-B6-AC2'],
    mutations: [{ file: REPORT, find: '${result.cases.map((x) => caseHtml(x, Number(c.materials.shoeS))).join(\'\\n\')}', replace: '${result.cases.slice(0, 1).map((x) => caseHtml(x, Number(c.materials.shoeS))).join(\'\\n\')}' }] },
  { name: 'the Kellogg label left off', covers: ['SHOE-B6-AC2'],
    mutations: [{ file: REPORT, find: '<h4>Local stress in the pipe</h4><div class="muted">${esc(KELLOGG_LABEL)}</div>', replace: '<h4>Local stress in the pipe</h4>' }] },
  { name: 'the benchmark status left off', covers: ['SHOE-B6-AC2'],
    mutations: [{ file: REPORT, find: '<li>${esc(BENCHMARK_TEXT)}</li>', replace: '' }] },
  { name: 'the allowable loads left off', covers: ['SHOE-B6-AC2'],
    mutations: [{ file: REPORT, find: '${limitsHtml(c)}\n', replace: '\n' }] },
  { name: 'the sizes\' load factors left off when asked', covers: ['SHOE-B6-AC2'],
    mutations: [{ file: REPORT, find: '${sizesHtml(c, sizeFactors)}', replace: '${sizesHtml(c, false)}' }] },
  { name: 'a failing support shown as passing', covers: ['SHOE-B6-AC2'],
    mutations: [{ file: REPORT, find: "const ratioCell = (x) => (x === null ? '<td></td>' : `<td>${verdict(x)}</td>`);", replace: "const ratioCell = (x) => (x === null ? '<td></td>' : `<td>${verdict(Math.min(x, 1))}</td>`);" }] },
  { name: 'typed text not escaped', covers: ['SHOE-B6-AC2'],
    mutations: [{ file: REPORT, find: "const esc = (s) => String(s ?? '').replace(/[&<>\"']/gu,", replace: "const esc = (s) => String(s ?? '').replace(/[]/gu," }] },
  { name: 'the example criteria not flagged', covers: ['SHOE-B6-AC2'],
    mutations: [{ file: REPORT, find: "${c.criteria.example ? ': these multipliers are an example, not a design basis.' : '.'}", replace: "." }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
