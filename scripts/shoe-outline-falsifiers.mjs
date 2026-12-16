/**
 * Decision 25, batch 2a: falsifiers for scripts/shoe-outline-check.mjs (SHOE-B2-AC1). Each breaks the outline engine
 * or the shoe presets in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const OUTLINE = 'src/app/shoe/weld-outline.js';
const MODEL = 'src/app/shoe/shoe-model.js';

export const CHECK = 'scripts/shoe-outline-check.mjs';
export const FALSIFIERS = [
  { name: 'the segment integral taken as the mean of the end squares', covers: ['SHOE-B2-AC1'],
    mutations: [{ file: OUTLINE, find: 'const sq3 = (a, b) => (a * a + a * b + b * b) / 3;', replace: 'const sq3 = (a, b) => (a * a + b * b) / 2;' }] },
  { name: 'the centroid not weighted by length', covers: ['SHOE-B2-AC1'],
    mutations: [{ file: OUTLINE, find: 'const xBar = list.reduce((sum, s) => sum + segLength(s) * (s.x1 + s.x2) / 2, 0) / length;', replace: 'const xBar = list.reduce((sum, s) => sum + (s.x1 + s.x2) / 2, 0) / list.length;' }] },
  { name: 'the distance c measured from the origin, not the centroid', covers: ['SHOE-B2-AC1'],
    mutations: [{ file: OUTLINE, find: 'cL = Math.max(cL, Math.abs(s.x1 - xBar), Math.abs(s.x2 - xBar));', replace: 'cL = Math.max(cL, Math.abs(s.x1), Math.abs(s.x2));' }] },
  { name: 'the circumferential line load uses the longitudinal distance', covers: ['SHOE-B2-AC1'],
    mutations: [{ file: OUTLINE, find: 'fC: MC ? Math.abs(MC) * props.cC / props.IC : 0,', replace: 'fC: MC ? Math.abs(MC) * props.cL / props.IC : 0,' }] },
  { name: 'a moment across a lone line not refused', covers: ['SHOE-B2-AC1'],
    mutations: [{ file: OUTLINE, find: 'if (MC && !(props.IC > 0)) reasons.push(', replace: 'if (false) reasons.push(' }] },
  { name: 'a web welded on both faces counted as one line twice', covers: ['SHOE-B2-AC1'],
    mutations: [{ file: MODEL, find: "if (p.faces === 'both') return [line(-t / 2), line(t / 2)];", replace: "if (p.faces === 'both') return [line(0), line(0)];" }] },
  { name: 'gussets laid along the pipe like webs', covers: ['SHOE-B2-AC1'],
    mutations: [{ file: MODEL, find: "const along = p.kind === 'web';", replace: 'const along = true;' }] },
  { name: 'the channel (D) built with its web in the middle', covers: ['SHOE-B2-AC1'],
    mutations: [{ file: MODEL, find: 'D: [web(L1 / 2, L2, L1, t),', replace: 'D: [web(L1 / 2, L2 / 2, L1, t),' }] },
  { name: 'the four webs of J spaced wrongly', covers: ['SHOE-B2-AC1'],
    mutations: [{ file: MODEL, find: '(i * L2) / 3', replace: '(i * L2) / 4' }] },
  { name: 'a plate lying on another not reported', covers: ['SHOE-B2-AC1'],
    mutations: [{ file: MODEL, find: 'if (seen.has(key(p))) problems.push', replace: 'if (false) problems.push' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
