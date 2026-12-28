/**
 * Branch connection, the calculation record: the case through the shared record (src/app/ui-kit/record.js). It shows
 * the hand check's own numbers (branch-reinforcement.js) and the moment check's (branch-moments.js) and works nothing out again. Pure: no DOM.
 */
import { buildRecordHtml } from '../ui-kit/record.js';
import { fixed } from '../ui-kit/fields.js';
import { BRANCH_FIELDS, branchScheduleOptions, normalizeBranchCase, runBranchCase } from './branch-case.js';
import { BRANCH_HAND_LIMITS } from './branch-reinforcement.js';
import { BRANCH_SIF_LIMITS } from './branch-sif.js';
import { branchSketchSvg } from './branch-sketch.js';
import { JOINT_LIMITS } from './branch-joint.js';
import { jointRecordHtml } from './branch-joint-view.js';
import { momentLimits, momentRecordHtml, momentSteps } from './branch-moment-view.js';
import { MOMENT_FIELDS, rowFields, typedCodeFields } from './branch-moment-inputs.js';

const EDITION = 'ASME B31.3-2008, as the CRF workbook cites it';
export const BRANCH_SOURCES = Object.freeze({
  THICKNESS: `${EDITION}: 304.1.2 eq. (3a)`,
  AREAS: `${EDITION}: 304.3.3`,
  WELDS: `${EDITION}: 304.3.3 with the least fillets of 328.5.4`,
  D300: 'ASME B31.3 Table D300, fabricated tee (the values before B31J)',
  EPRI: 'EPRI TR-110996 (1998), eqs. 2-7 to 2-9',
  EPRI_K: 'EPRI TR-110996 (1998), eqs. 4-11, 4-18 and 4-25',
  LEG: `${EDITION}: 328.5.4, the least fillet weld`,
  FE_K: 'This app\'s shell FE; k as EPRI TR-110996 (1998) defines it, eqs. 4-3 and 4-4',
  FE_C: 'This app\'s shell FE; C as EPRI TR-110996 (1998), Table 2-8',
  HOT: 'This app\'s shell FE; reading points of the IIW fatigue design recommendations (structural hot spot stress)',
});

function steps({ reinforcement: r, d300, epri }) {
  if (!r.ok) return [];
  const a = r.areas;
  const S = BRANCH_SOURCES;
  const step = (what, equation, numbers, source) => ({ what, equation, numbers, source });
  const three = (v) => `in-plane ${fixed(v.inPlane)}, out-of-plane ${fixed(v.outOfPlane)}, torsion ${fixed(v.torsion)}`;
  return [
    step('Run pressure thickness', 'th = P·Dh / 2(Sh·Eh·Wh + P·Yh)', `${fixed(r.th, 3)} mm`, S.THICKNESS),
    step('Branch pressure thickness', 'tb = P·Db / 2(Sb·Eb·Wb + P·Yb)', `${fixed(r.tb, 3)} mm`, S.THICKNESS),
    step('Minimum walls', 'nominal × (1 − mill tolerance); the pad with the run\'s', `Th ${fixed(r.Th, 3)}, Tb ${fixed(r.Tb, 3)}, Tr ${fixed(r.Tr, 3)} mm`, S.AREAS),
    step('Zone height', 'L4 = min(2.5(Th − c), 2.5(Tb − c) + Tr)', `${fixed(r.L4, 3)} mm`, S.AREAS),
    step('Hole length in the run', 'd1 = (Db − 2(Tb − c)) / sin β', `${fixed(r.d1)} mm`, S.AREAS),
    step('Zone half-width', 'd2 = max(d1, (Tb − c) + (Th − c) + d1/2), at most Dh', `${fixed(r.d2)} mm`, S.AREAS),
    step('Area required', 'A1 = th·d1·(2 − sin β)', `${fixed(a.A1)} mm²`, S.AREAS),
    step('Run\'s spare wall', 'A2 = (2d2 − d1)(Th − th − c)', `${fixed(a.A2)} mm²`, S.AREAS),
    step('Branch\'s spare wall', `A3 = 2·L4·(Tb − tb − c) / sin β${a.A3 < a.A3full ? ' × Sb/Sh' : ''}`, `${fixed(a.A3)} mm²`, S.AREAS),
    step('Pad and welds', 'A4 = pad + branch fillet + pad fillet, inside the zone', `${fixed(a.padArea)} + ${fixed(a.branchWeld)} + ${fixed(a.padWeld)} = ${fixed(a.A4)} mm²`, S.WELDS),
    step('Area available', 'A2 + A3 + A4', `${fixed(r.available)} mm²`, S.AREAS),
    ...(d300 ? [step('Stress intensification, code table', `${d300.form}; io = 0.9 / h^(2/3), ii = 0.75·io + 0.25, each at least 1`, `h ${fixed(d300.h, 3)}: in-plane ${fixed(d300.inPlane)}, out-of-plane ${fixed(d300.outOfPlane)}`, S.D300)] : []),
    ...(epri ? [
      step('Stress intensification, branch end', 'ii = 0.515 (R/T)^1.05 (r/t)^−0.387 (r/R)^0.49; io = 1.28 (1.28 r/R − (r/R)^4) (R/T)^1.4 (r/t)^−0.558 (r/R)^0.4057; it = 0.85 (R/T) (r/t)^−0.5 (r/R)^2.1; each at least 1 (unreinforced branch)', `R/T ${fixed(epri.ratios.RT)}, r/t ${fixed(epri.ratios.rt)}, r/R ${fixed(epri.ratios.rR, 3)}: ${three(epri.i.branch)}`, S.EPRI),
      step('Flexibility factor, branch', 'ki = 0.488 (D/T)^1.279 (d/D)^0.391 (d/t)^−0.602; ko = 0.828 (3 d/D − 3.75 (d/D)² + (d/D)³) (D/T)^1.72 (d/D)^0.5057 (d/t)^−0.717; kt = 2.43 (D/T)^0.751 (d/D)^2.11 (d/t)^−0.553 (unreinforced branch)', three(epri.k), S.EPRI_K),
    ] : []),
  ];
}

/** The joint comparison's steps, when one was run for this case (branch-joint-panel.js). */
function jointSteps(joint) {
  if (!joint) return [];
  const S = BRANCH_SOURCES;
  const three = (v) => (v.inPlane === null ? 'not read (narrow pad)' : `in-plane ${fixed(v.inPlane)}, out-of-plane ${fixed(v.outOfPlane)}, torsion ${fixed(v.torsion)}`);
  const both = (id) => `joined at the weld line: ${three(joint.line[id])}; rigid over the weld leg: ${three(joint.rigid[id])}`;
  return [
    { what: 'Fillet weld leg in the shell FE', equation: 'leg = tc·√2, tc = min(0.7·T̄b, 6 mm)', numbers: `${fixed(joint.leg)} mm`, source: S.LEG },
    { what: 'Flexibility k, both joints', equation: 'k = (φ_FE − φ_beam)·E·Ib / (M·do)', numbers: both('k'), source: S.FE_K },
    { what: 'Stress index C just outside the weld toes, both joints', equation: 'C = largest stress intensity / (M/Z)', numbers: both('C'), source: S.FE_C },
    { what: 'Hot spot on the run, both joints', equation: '(σ(0.4t) + (σ(0.4t) − σ(1.0t))·0.4/0.6) / (M/Z)', numbers: both('hot'), source: S.HOT },
  ];
}

function verdict({ reinforcement: r }) {
  if (!r.ok) return { pass: false, text: r.reasons.join(' ') };
  const outside = r.inRange ? '' : ` Outside B31.3 304.3.1: ${r.applicability.join(' ')}`;
  return { pass: r.adequate && r.inRange, text: `${r.adequate ? 'Adequate' : 'Not adequate'} for internal pressure: ${fixed(r.available, 1)} mm² available against ${fixed(r.required, 1)} mm² required.${outside}${r.notes.length ? ` ${r.notes.join(' ')}` : ''}` };
}

const TITLES = Object.freeze({ design: 'Design', run: 'Run pipe (header)', branch: 'Branch pipe', pad: 'Reinforcing pad' });

/** The record for a case. generatedAt is a Date; fixed, it gives the same page each time. joint: the finished comparison, if any. */
export function buildBranchRecordHtml(raw, { generatedAt = new Date(), appVersion = '', joint = null } = {}) {
  const c = normalizeBranchCase(raw);
  const run = runBranchCase(c);
  const r = run.reinforcement;
  const schedules = branchScheduleOptions(c);
  const withOptions = (f) => (schedules[f[0]] ? [...f.slice(0, 4), { ...f[4], options: schedules[f[0]] }] : f);
  const outsideEpri = run.epri && !run.epri.inRange ? [`This case is outside the EPRI equations' FE range: ${run.epri.outside.join('; ')}.`] : [];
  const m = run.moments; // null while no moment is typed: then the record has nothing of them
  return buildRecordHtml({
    title: 'Branch connection: calculation record', caseTitle: c.title, values: c, states: { ...run.states, ...run.momentStates },
    groups: [
      ...Object.entries(BRANCH_FIELDS).filter(([g]) => g !== 'pad' || c.pad.on).map(([g, fields]) => ({ title: TITLES[g], fields: fields.map(withOptions) })),
      ...(m ? [{ title: 'Moments on the connection', fields: [...rowFields(c.moments), ...MOMENT_FIELDS, ...typedCodeFields(c.moments)] }] : []),
    ],
    sketch: branchSketchSvg(c), steps: r.ok || m?.ok ? [...steps(run), ...momentSteps(m), ...jointSteps(r.ok ? joint : null)] : [], refused: r.ok ? '' : r.reasons.join(' '), verdict: verdict(run),
    bars: r.ok ? [{ label: 'Reinforcement area', value: r.required, allowable: r.available, unit: 'mm²', basis: `area available, A2 + A3 + A4 (${BRANCH_SOURCES.AREAS})` }] : [],
    extra: [momentRecordHtml(m), r.ok && joint ? jointRecordHtml(joint) : ''].filter(Boolean).join('\n'),
    limits: [...BRANCH_HAND_LIMITS, ...BRANCH_SIF_LIMITS, ...outsideEpri, ...(m ? momentLimits(m) : []), ...(joint ? JOINT_LIMITS : []), joint ? 'The shell FE cross-check itself is not in this record, only the comparison of the two joints.' : 'The shell FE cross-check is not in this record.'],
    generatedAt, appVersion,
  });
}
