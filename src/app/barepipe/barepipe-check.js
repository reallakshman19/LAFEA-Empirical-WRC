/**
 * Bare pipe on a bearing: the check (owner, 2026-12-26: "switch the bare pipe check to shell theory"; docs/BARE-PIPE.md). The shell theory's highest stress
 * intensity at the bearing decides; the workbook's S stands beside it with its own ratio, for comparison. Pure; no DOM. MPa.
 *
 * The limit is still the workbook's 0.67·Sh. No code gives one for the stress a support's load puts in a bare pipe, and the sources that are used in its place differ
 * (`BARE_PIPE_LIMITS`): each is worked out and shown, and 0.67·Sh, the lowest, decides until the owner picks another.
 * With a pad the shell theory does not apply, so there is no verdict: the shell FE is the only answer there.
 */
import { WORKBOOK_ALLOWABLE_FACTOR } from './barepipe-hand.js';

/** `factor` times Sh on the shell theory's highest stress intensity, bending included. */
export const BARE_PIPE_LIMITS = Object.freeze([
  Object.freeze({ id: 'WORKBOOK', factor: WORKBOOK_ALLOWABLE_FACTOR, name: 'The workbook\'s limit', decides: true,
    source: 'The CRF workbook. A published span check has the same 67 % (Far East Piper Reference, "Pipe support", after Kellogg and Peng), but on the stretch round the pipe, 0.643·F·√R / ((L + W)·t^1.5), not on its bending, which is most of the shell theory\'s stress.' }),
  Object.freeze({ id: 'PRIMARY', factor: 1.5, name: 'Local membrane and bending, both taken as primary', decides: false,
    source: 'ASME VIII-2, 5.2.2.4: PL + Pb to 1.5·S, for a load that stays; the app\'s own rule for a sustained load at a junction (docs/STRESS-CATEGORIES.md). ASME Class 2 and 3 piping has the same 1.5·Sh for sustained loads. Both are on the total, so pressure and the pipe\'s own bending come out of it first.' }),
  Object.freeze({ id: 'SECONDARY', factor: 3, name: 'The bending taken as secondary', decides: false,
    source: 'ASME VIII-2, Table 5.6 and 5.5.6: PL + Pb + Q to 3·S, by analogy, as WRC 107 and 537 are used at a nozzle. The table names no bare pipe on a support, and this is a limit on a range of loads, not on a load that stays.' }),
]);

/** run: runBarePipeCase's { hand, shell }. Returns { ok: false, reasons } or { ok, stress, at, surface, limit, allowable, ratio, pass, limits: [{ ...limit, allowable, ratio, pass }], load }.
 * `load`: how many times the case's load the check allows; every stress grows with it. */
export function barePipeCheck({ hand, shell }) {
  if (!hand.ok) return { ok: false, reasons: hand.reasons };
  if (!shell.ok) return { ok: false, reasons: [...shell.reasons, 'The shell FE gives its stress; hold that to your limit.'] };
  const stress = shell.governing.intensity; const Sh = hand.allowable / WORKBOOK_ALLOWABLE_FACTOR;
  const limits = BARE_PIPE_LIMITS.map((l) => { const allowable = l.factor * Sh; return { ...l, allowable, ratio: stress / allowable, pass: stress <= allowable }; });
  const limit = limits.find((l) => l.decides);
  return { ok: true, stress, at: shell.governing.id === 'CENTRE' ? 'the bearing\'s centre' : 'the bearing\'s end', surface: shell.governing.surface, limit, allowable: limit.allowable, ratio: limit.ratio, pass: limit.pass, limits, load: 1 / limit.ratio };
}
