/**
 * Branch connection: what is typed for the moment check (branch-moments.js), kept in the case as `moments`: for the branch and for the
 * run, a row for each kind of load, all blank at the start, then the cold allowable and the cycles. The cold allowable is filled from
 * the database once a displacement range is typed: the lower Table A-1 value of the two materials chosen, up to 38 °C. Then `code`: what the
 * engineer reads in their own copy of the codes, all blank at the start (CODE_VALUES), and the edition of B31J. Pure; no DOM.
 */
import { allowableStress } from '../../data/engineering-db.js';
import { FIELD_STATES, INPUT_REQUIRED, fieldState, isBlank } from '../ui-kit/fields.js';
import { B31J_EDITIONS } from './branch-b31j.js';
import { CODE_VALUES, FULL_F_CYCLES, MOMENT_ACTIONS, MOMENT_KINDS, MOMENT_LEGS, startedRows } from './branch-moments.js';

const COLD_C = 20; // Table A-1's first column, up to 100 °F
const numberOrBlank = (v) => (typeof v !== 'object' && !isBlank(v) && Number.isFinite(Number(v)) ? Number(v) : '');

/** The case's moments with every place present; anything that is not a number is blank. */
export function normalizeMoments(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const legs = MOMENT_LEGS.map(([leg]) => [leg, Object.fromEntries(MOMENT_KINDS.map(([kind]) => [kind, Object.fromEntries(MOMENT_ACTIONS.map(([a]) => [a, numberOrBlank(r[leg]?.[kind]?.[a])]))]))]);
  const code = { ...Object.fromEntries(CODE_VALUES.map(({ key }) => [key, numberOrBlank(r.code?.[key])])), edition: B31J_EDITIONS.includes(String(r.code?.edition ?? '')) ? String(r.code.edition) : '' };
  return { ...Object.fromEntries(legs), Sc: numberOrBlank(r.Sc), cycles: numberOrBlank(r.cycles), code };
}

/** The two fields under the rows, as page-kit fields. */
export const MOMENT_FIELDS = Object.freeze([
  ['moments.Sc', 'Cold allowable Sc', 'MPa', 'For the displacement range: the basic allowable at the coldest metal temperature of the cycle, the lower of the two pipes\'.', { group: 'Moments', required: false }],
  ['moments.cycles', 'Displacement cycles N', '', `Full cycles over the life. Blank takes f = 1, which holds up to ${FULL_F_CYCLES.toLocaleString('en')}.`, { group: 'Moments', required: false }],
]);
/** The code values of the engineer's own, as page-kit fields; the edition is a dropdown. */
export const CODE_FIELDS = Object.freeze([
  ...CODE_VALUES.map((v) => [`moments.code.${v.key}`, v.name, v.unit, `B31.3 ${v.paragraph}. Blank takes ${v.own}.`, { group: 'Moments', required: false }]),
  ['moments.code.edition', 'Edition of ASME B31J', '', 'The one your project works to. Not chosen, a check has to pass with both.', { group: 'Moments', required: false, kind: 'select', options: B31J_EDITIONS.map((e) => ({ value: e, label: `B31J-${e}` })) }],
]);
/** The ones that were typed or chosen, for the record: with none, the record is as it was before they could be. */
export const typedCodeFields = (moments) => CODE_FIELDS.filter(([path]) => !isBlank(moments.code[path.split('.')[2]]));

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
  const Sc = wantsCold(c) && isBlank(c.moments.Sc) && isBlank(c.moments.code.SA) ? { state: FIELD_STATES.REQUIRED, text: INPUT_REQUIRED } : fieldState(scField, { value: c.moments.Sc, database: cold });
  const rows = rowFields(c.moments).map((f) => [f[0], fieldState(f, { value: f[0].split('.').reduce((o, k) => o[k], c) })]);
  const code = CODE_FIELDS.map((f) => [f[0], fieldState(f, { value: c.moments.code[f[0].split('.')[2]] })]);
  return { ...Object.fromEntries(code), 'moments.Sc': Sc, 'moments.cycles': fieldState(cyclesField, { value: c.moments.cycles }), ...Object.fromEntries(rows) };
}
