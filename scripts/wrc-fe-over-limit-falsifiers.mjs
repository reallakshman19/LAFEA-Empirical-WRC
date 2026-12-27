/** Falsifiers for scripts/wrc-fe-over-limit-check.mjs (docs/TABS-2-TO-7-REVIEW.md): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const A = 'src/app';
const one = (name, file, find, replace) => ({ name, covers: ['WRC-FE-OVER-LIMIT'], mutations: [{ file: `${A}/${file}`, find, replace }] });
const STALE = (tab) => `    $('[data-role="${tab}-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey());\n`;

export const CHECK = 'scripts/wrc-fe-over-limit-check.mjs';
export const FALSIFIERS = [
  one('a warning although the hand check fails', 'convergence/fe-over-limit.js', '!passes || !findings.length', '!findings.length'),
  one('a number that has not settled is called settled', 'convergence/fe-over-limit.js', "f.judged?.verdict === 'PASS'", "f.judged?.verdict !== 'NOT_JUDGED'"),
  one('categories within their limit are warned about', 'convergence/fe-over-limit.js', '.filter((i) => !i.pass)', '.filter((i) => i.pass)'),
  one('categories held to no limit are warned about', 'convergence/fe-over-limit.js', "if (categories?.status !== 'CALCULATED') return [];", 'if (!categories.items) return [];'),
  one('the first of two alike points is named again', 'trunnion/trunnion-compare.js', 'Math.abs(b.signed[signedKey]) > Math.abs(a.signed[signedKey]) ? b : a', 'a'),
  one('the value is the one with signs', 'trunnion/trunnion-compare.js', 'return { value, location: named.location', 'return { value: Math.abs(named.signed[signedKey]), location: rows[0].location'),
  ...['trunnion', 'branch', 'barepipe', 'skirt', 'extpressure'].map((tab) => one(`the ${tab} tab's old-run note is not worked out with a new run`, `${tab}/${tab}-panel.js`, STALE(tab), '')),
  one('the trunnion warning stays for another trunnion', 'trunnion/trunnion-panel.js', "} else showOver('');", '}'),
  one('the shoe warning stays for another shoe', 'shoe/shoe-fe-panel.js', "if (!run?.results.length || run.key !== runKey(getState())) { onOver(() => ''); return; }", "if (!run?.results.length) { onOver(() => ''); return; }"),
  one('the shoe sketch keeps the first load case', 'shoe/shoe-sketch.js', 'c.cases[selected] ?? c.cases[0]', 'c.cases[0]'),
  one('FA always points away', 'trunnion/trunnion-sketch.js', 'minus(FA)\n', 'minus(0)\n'),
  one('FC always comes out of the page', 'trunnion/trunnion-sketch.js', 'minus(FC)\n', 'minus(0)\n'),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
