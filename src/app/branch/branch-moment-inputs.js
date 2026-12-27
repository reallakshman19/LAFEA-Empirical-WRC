/**
 * Branch connection: what is typed for the moment check (branch-moments.js), kept in the case as `moments`: for the branch and for the
 * run, a row for each kind of load, all blank at the start, then the cold allowable and the cycles. The cold allowable is filled from
 * the database once a displacement range is typed: the lower Table A-1 value of the two materials chosen, up to 38 °C. Pure; no DOM.
 */
import { allowableStress } from '../../data/engineering-db.js';
import { FIELD_STATES, INPUT_REQUIRED, fieldState, isBlank } from '../ui-kit/fields.js';
import { FULL_F_CYCLES, MOMENT_ACTIONS, MOMENT_KINDS, MOMENT_LEGS, startedRows } from './branch-moments.js';

const COLD_C = 20; // Table A-1's first column, up to 100 °F
const numberOrBlank = (v) => (typeof v !== 'object' && !isBlank(v) && Number.isFinite(Number(v)) ? Number(v) : '');

/** The case's moments with every place present; anything that is not a number is blank. */
export function normalizeMoments(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const legs = MOMENT_LEGS.map(([leg]) => [leg, Object.fromEntries(MOMENT_KINDS.map(([kind]) => [kind, Object.fromEntries(MOMENT_ACTIONS.map(([a]) => [a, numberOrBlank(r[leg]?.[kind]?.[a])]))]))]);
  return { ...Object.fromEntries(legs), Sc: numberOrBlank(r.Sc), cycles: numberOrBlank(r.cycles) };
}

/** The two fields under the rows, as page-kit fields. */
export const MOMENT_FIELDS = Object.freeze([
  ['moments.Sc', 'Cold allowable Sc', 'MPa', 'For the displacement range: the basic allowable at the coldest metal temperature of the cycle, the lower of the two pipes\'.', { group: 'Moments', required: false }],
  ['moments.cycles', 'Displacement cycles N', '', `Full cycles over the life. Blank takes f = 1, which holds up to ${FULL_F_CYCLES.toLocaleString('en')}.`, { group: 'Moments', required: false }],
]);
/** One typed number of a row, as a field for the record: 'Branch, sustained: in-plane'. */
export const rowFields = (moments) => startedRows(moments).flatMap(([leg, kind]) => MOMENT_ACTIONS.map(([a, name, unit]) => [
  `moments.${leg}.${kind}.${a}`, `${MOMENT_LEGS.find(([k]) => k === leg)[1]}, ${MOMENT_KINDS.find(([k]) => k === kind)[1].toLowerCase()}: ${name.toLowerCase()}`, unit, '', { required: a !== 'F' },
]));

/** The database's cold allowable for the two pipes' materials: the lower one's lookup answer, or null when a material is not chosen. */
export function coldAllowable(c) {
  if (isBlank(c.run.grade) || isBlank(c.branch.grade)) return null;
  const answers = [c.run, c.branch].map((p) => allowableStress(p.grade, COLD_C));
  return answers.every((a) => a.ok) ? answers.reduce((a, b) => (b.value < a.value ? b : a)) : null;
}
const wantsCold = (c) => startedRows(c.moments).some(([, kind]) => kind === 'displacement');

/** Fills the cold allowable after one input changed: when it is blank and wanted, or was the old materials'. One that was typed or cleared stays. */
export function withColdAllowable(before, after, path) {
  if (path === 'moments.Sc' || !wantsCold(after)) return after;
  const Sc = after.moments.Sc;
  const old = coldAllowable(before);
  const now = coldAllowable(after);
  if (isBlank(Sc) ? now : old && old.value === Number(Sc) && now?.value !== Sc) after.moments.Sc = now ? now.value : '';
  return after;
}

/** Where each number of the moment check came from, by path (the page kit's states). */
export function momentStates(c) {
  const cold = coldAllowable(c);
  const [scField, cyclesField] = MOMENT_FIELDS;
  const Sc = wantsCold(c) && isBlank(c.moments.Sc) ? { state: FIELD_STATES.REQUIRED, text: INPUT_REQUIRED } : fieldState(scField, { value: c.moments.Sc, database: cold });
  const rows = rowFields(c.moments).map((f) => [f[0], fieldState(f, { value: f[0].split('.').reduce((o, k) => o[k], c) })]);
  return { 'moments.Sc': Sc, 'moments.cycles': fieldState(cyclesField, { value: c.moments.cycles }), ...Object.fromEntries(rows) };
}
