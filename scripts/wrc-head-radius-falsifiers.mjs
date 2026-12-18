/**
 * Falsifiers for scripts/wrc-head-radius-check.mjs: each breaks the ellipsoidal head's radius helper, its notes or the
 * report in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const CALC = 'src/app/wrc/wrc-sphere-calc.js';

export const CHECK = 'scripts/wrc-head-radius-check.mjs';
export const FALSIFIERS = [
  { name: 'L with 0.45 for 0.44', mutations: [{ file: CALC, find: 'const L = D * (0.44 * k + 0.02);', replace: 'const L = D * (0.45 * k + 0.02);' }] },
  { name: 'the knuckle with 0.08 left out', mutations: [{ file: CALC, find: 'const r = D * (0.5 / k - 0.08);', replace: 'const r = D * (0.5 / k);' }] },
  { name: 'a 2:1 head taken as D/2 deep', mutations: [{ file: CALC, find: "!Number.isFinite(Number(h)) ? D / 4 : Number(h);", replace: "!Number.isFinite(Number(h)) ? D / 2 : Number(h);" }] },
  { name: 'k as D/h', mutations: [{ file: CALC, find: 'const k = D / (2 * b);', replace: 'const k = D / b;' }] },
  { name: 'the crown ends at the knuckle centre', mutations: [{ file: CALC, find: 'const crownEdge = (a - r) * L / (L - r);', replace: 'const crownEdge = a - r;' }] },
  { name: 'R1 as R2', mutations: [{ file: CALC, find: 'const R1 = q ** 1.5 / (a ** 4 * b);', replace: 'const R1 = Math.sqrt(q) / b;' }] },
  { name: 'the k range not enforced', mutations: [{ file: CALC, find: 'const inRange = k >= ELLIPSOIDAL_K_RANGE.minimum - 1e-12', replace: 'const inRange = true || k >= ELLIPSOIDAL_K_RANGE.minimum - 1e-12' }] },
  { name: 'the attachment\'s size left out of the crown test', mutations: [{ file: CALC, find: 'const edge = offset + Math.max(0, reach);', replace: 'const edge = offset;' }] },
  { name: 'a square reaches only its half-width', mutations: [{ file: CALC, find: 'const reach = rect ? Math.SQRT2 * num(input.attachmentWidth) / 2', replace: 'const reach = rect ? num(input.attachmentWidth) / 2' }] },
  { name: 'L said to be in use whatever the radius', mutations: [{ file: CALC, find: 'used: radius.inRange && Math.abs(num(input.headInsideRadius) - radius.L) <= 1e-6 * radius.L', replace: 'used: radius.inRange' }] },
  { name: 'the notes not added to the result', mutations: [{ file: CALC, find: "warnings.push(WRC_HEAD_TEXT[g.shell], ...headRadiusNotes(input, (mm) => `${len(mm, 1)} ${u.length}`));", replace: 'warnings.push(WRC_HEAD_TEXT[g.shell]);' }] },
  { name: 'the helper on every shell', mutations: [{ file: CALC, find: "if (input?.shellType !== 'ELLIPSOIDAL_HEAD' || !(num(input.headInsideDiameter) > 0)) return null;", replace: 'if (!(num(input?.headInsideDiameter) > 0)) return null;' }] },
  { name: 'the report row left out', mutations: [{ file: 'src/app/wrc/wrc-report.js', find: '  if (!hr?.used) return \'\';', replace: "  if (hr || !hr) return '';" }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
