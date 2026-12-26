/** Falsifiers for scripts/wrc-bare-pipe-verdict-check.mjs (docs/BARE-PIPE.md): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const CHECKED = 'src/app/barepipe/barepipe-check.js'; const PANEL = 'src/app/barepipe/barepipe-panel.js'; const RECORD = 'src/app/barepipe/barepipe-record.js';
const one = (name, file, find, replace) => ({ name, covers: ['WRC-BARE-PIPE-VERDICT'], mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-bare-pipe-verdict-check.mjs';
export const FALSIFIERS = [
  one('the workbook\'s stress decides again', CHECKED, 'const stress = shell.governing.intensity;', 'const stress = hand.S;'),
  one('a looser limit decides', CHECKED, 'limits.find((l) => l.decides)', 'limits.find((l) => l.factor === 1.5)'),
  one('a pad gets a verdict', CHECKED, 'if (!shell.ok) return { ok: false,', 'if (!shell.ok) return { ok: true, pass: hand.pass,'),
  one('a limit forgets its factor', CHECKED, 'const allowable = l.factor * Sh;', 'const allowable = Sh;'),
  one('the load it allows is upside down', CHECKED, 'load: 1 / limit.ratio', 'load: limit.ratio'),
  one('the tab is green on a fail', PANEL, "check.pass ? 'shoe__verdict--ok' : 'shoe__verdict--bad'", "h.pass ? 'shoe__verdict--ok' : 'shoe__verdict--bad'"),
  one('the record leaves the workbook\'s figure out', RECORD, '(ratio ${fmt(k.ratio, 3)}). ${own}</p>', '(ratio ${fmt(k.ratio, 3)}).</p>'),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
