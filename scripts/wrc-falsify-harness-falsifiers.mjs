/**
 * Modelling tool spec, core step C0: falsifiers for the falsifier harness's own check
 * (scripts/wrc-falsify-harness-check.mjs). Each breaks one rule of the harness; its check must notice.
 * Run: node scripts/wrc-falsify-harness-falsifiers.mjs
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const H = 'scripts/lib/falsify.mjs';
const W = 'scripts/lib/work-packages.mjs';
export const CHECK = 'scripts/wrc-falsify-harness-check.mjs';
export const FALSIFIERS = [
  {
    name: 'a failing check is not counted as killed', covers: ['C0-AC1'],
    mutations: [{ file: H, find: "return { outcome: 'killed', detail: firstAssertion(output) };", replace: "return { outcome: 'crashed', detail: '' };" }],
  },
  {
    name: 'a find that occurs twice on disk is accepted', covers: ['C0-AC2'],
    mutations: [{ file: H, find: "if (n !== 1) return { outcome: 'stale'", replace: "if (n === 0) return { outcome: 'stale'" }],
  },
  {
    name: 'a stale run is reported as a crash', covers: ['C0-AC2'],
    mutations: [{ file: H, find: "if (run.status === 3) return { outcome: 'stale'", replace: "if (run.status === 3) return { outcome: 'crashed'" }],
  },
  {
    name: 'a passing check counts as killed', covers: ['C0-AC3'],
    mutations: [{ file: H, find: "if (run.status === 0) return { outcome: 'survived'", replace: "if (run.status === 0) return { outcome: 'killed'" }],
  },
  {
    name: 'the runner lets a survivor through', covers: ['C0-AC3'],
    mutations: [{ file: H, find: "if (r.outcome !== 'killed') bad.push", replace: 'if (false) bad.push' }],
  },
  {
    name: 'coverage ignores a criterion with no falsifier', covers: ['C0-AC4'],
    mutations: [{ file: W, find: 'if (c.falsifiable && !covered.has(c.id))', replace: 'if (false)' }],
  },
  {
    name: 'scope ignores the deny list', covers: ['C0-AC5'],
    mutations: [{ file: W, find: 'if (matches(file, deny)) problems.push', replace: 'if (false) problems.push' }],
  },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
