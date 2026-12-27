/**
 * The strength of the attachment's own wall where it meets the shell: a round nozzle or trunnion as a beam, against an
 * allowable of its own. Off until that allowable is entered.
 *
 * WRC 537 gives the stress in the shell only (§3.5.1 says the nozzle's can be higher). This is not a WRC 537 rule but the
 * ordinary section check, all in one place and on the safe side:
 *   σ along the wall = −P/A ± M/Z, M the resultant of both moments (+P pushes the attachment in, so it compresses it);
 *   τ = the highest transverse shear of the section, 4V/3A·(ro² + ro·ri + ri²)/(ro² + ri²) (2V/A thin, 4V/3A solid), V the
 *       resultant of both forces, plus the torsion MT·ro/J, taken together with the highest bending although the two
 *       peak at different places round the wall;
 *   pressure, in a nozzle only (a trunnion holds none): its mean stresses in the wall, around p·ri/t (external p·ro/t),
 *       through the wall −|p|/2, and along the wall its own end pull, taken both with and without, because the loads
 *       entered may or may not include it.
 * The value is the highest stress intensity (Tresca) of these. With every direction of the loads chosen, P is taken both
 * ways; the rest does not change with the directions.
 *
 * The limit is S of the attachment for every case, k·S for an occasional one: bending is held to S like a membrane
 * stress, not to 1.5·S, and thermal loads get no secondary range (judgement, the strict side; no code is quoted).
 * The wall is the typed one less its own corrosion allowance (wrc-attachment-wall.js). While that allowance is blank and the
 * shell has one, `uncorroded` says what the check would give with the shell's taken off too: shown, never used.
 * Not included: the extra local bending at the joint itself, stress concentration, buckling and the weld.
 * Lengths in mm, loads in N and N·mm, stresses in MPa. Pure functions, no DOM.
 */
import { attachmentSideException } from './wrc-attachment-side.js';
import { attachmentCorrosionProblem, attachmentWall } from './wrc-attachment-wall.js';
import { loadTypeOf, occasionalFactor } from './wrc-load-types.js';

export const NOZZLE_WALL_HELP = 'Optional. The allowable stress of the nozzle or trunnion itself. With it, the attachment\'s own wall is checked as a beam: axial force, both moments, shear, torsion and, in a nozzle, pressure. '
  + 'Blank leaves this out. The check counts in the overall PASS or FAIL.';

/** True when the check is asked for: a round attachment with something entered as its allowable. */
export const nozzleWallOn = (input) => input?.attachmentType !== 'RECTANGULAR' && String(input?.nozzleAllowable ?? '').trim() !== '';

/** The round section: outside diameter d and wall t (t null: solid). Areas in mm², Z in mm³, J in mm⁴. */
export function wallSection(d, t = null) {
  const ro = d / 2;
  const ri = t === null ? 0 : ro - t;
  const A = Math.PI * (ro ** 2 - ri ** 2);
  const I = Math.PI * (ro ** 4 - ri ** 4) / 4;
  return { ro, ri, A, Z: I / ro, J: 2 * I, shearFactor: (4 / 3) * (ro ** 2 + ro * ri + ri ** 2) / (ro ** 2 + ri ** 2) };
}

/** Tresca stress intensity of σ along, σ around, τ between them, and σ through the wall. */
export function wallIntensity(along, around, tau, through) {
  const mid = (along + around) / 2;
  const R = Math.hypot((along - around) / 2, tau);
  return Math.max(mid + R, through) - Math.min(mid - R, through);
}

/** The mean pressure stresses in the wall: around, through, and along from the pressure's own end pull. */
export function wallPressure({ ro, ri }, p) {
  if (!p || !(ri > 0)) return { around: 0, through: 0, pull: 0 };
  const r = p > 0 ? ri : ro;
  return { around: p * r / (ro - ri), through: -Math.abs(p) / 2, pull: p * r ** 2 / (ro ** 2 - ri ** 2) };
}

const short = (n) => String(Number(n.toFixed(3)));

const nounOf = (input) => (input.attachmentType === 'TRUNNION' ? 'trunnion' : 'nozzle');
const isSolid = (input) => input.attachmentType === 'TRUNNION' && input.trunnionConstruction !== 'HOLLOW';

/** A blocked-reason text when the check is asked for and cannot be made, else ''. An unmade check must not read as a pass. */
export function nozzleWallProblem(input) {
  if (!nozzleWallOn(input)) return '';
  const noun = nounOf(input);
  if (!(Number(input.nozzleAllowable) > 0)) return `The allowable stress of the ${noun} must be a number above 0.`;
  if (isSolid(input)) return '';
  const { nominal } = attachmentWall(input);
  if (!(nominal > 0 && nominal < Number(input.attachmentOutsideDiameter) / 2)) {
    return `The check of the ${noun}'s own wall needs its wall thickness, less than its outside radius.`;
  }
  return attachmentCorrosionProblem(input, noun);
}

/**
 * For one load case; `loads` in N and N·mm ({ P, Vc, Vl, Mc, Ml, Mt }), the input free of nozzleWallProblem. Null when the
 * check is not asked for. { status: 'NO_S', noun } when the shell has no allowable: the code check is then off, this with
 * it. Else status OK with d, t (corroded), nominal, corrosion, S, k, section, pressure, axial (+ tension), bending, shear, torsion, and `item`, a
 * code-check item. `uncorroded` ({ shell: its allowance, item: the check with that taken off, or null when no wall is left }) is
 * there only while the attachment's own allowance is blank and the shell's is not 0.
 */
export function nozzleWall(input, loads) {
  if (!nozzleWallOn(input)) return null;
  const noun = nounOf(input);
  if (!(Number(input.allowableS) > 0)) return { status: 'NO_S', noun };
  const S = Number(input.nozzleAllowable);
  const occasional = loadTypeOf(input) === 'OCCASIONAL';
  const k = occasional ? occasionalFactor(input) : 1;
  const d = Number(input.attachmentOutsideDiameter);
  const solid = isSolid(input);
  const wall = solid ? null : attachmentWall(input);
  const t = solid ? null : wall.t;
  const section = wallSection(d, t);
  const pressure = wallPressure(section, noun === 'nozzle' ? Number(input.designPressure) || 0 : 0);
  const axial = -loads.P / section.A;
  const bending = Math.hypot(loads.Mc, loads.Ml) / section.Z;
  const shear = section.shearFactor * Math.hypot(loads.Vc, loads.Vl) / section.A;
  const torsion = Math.abs(loads.Mt) * section.ro / section.J;
  const axials = input.loadDirections === 'WORST' ? [axial, -axial] : [axial];
  let value = 0;
  for (const pull of [0, pressure.pull]) {
    for (const force of axials) {
      for (const bend of [bending, -bending]) value = Math.max(value, wallIntensity(pull + force + bend, pressure.around, shear + torsion, pressure.through));
    }
  }
  const limit = k * S;
  const shellCorrosion = Number(input.corrosionAllowance);
  const uncorroded = !solid && !wall.given && shellCorrosion > 0
    ? { shell: shellCorrosion, item: shellCorrosion < wall.nominal ? nozzleWall({ ...input, attachmentCorrosion: shellCorrosion }, loads).item : null } : null;
  return {
    status: 'OK', noun, solid, d, t, ...(solid ? {} : { nominal: wall.nominal, corrosion: wall.corrosion }), ...(uncorroded ? { uncorroded } : {}), S, k, section, pressure, axial, bending, shear, torsion,
    item: {
      id: 'WALL', label: `Stress in the ${noun}'s own wall`, value, location: '—', limit,
      limitText: `${occasional ? `${short(k)} × ` : ''}S of the ${noun}`, ratio: value / limit, pass: value <= limit,
    },
  };
}

/** The attachment's code check with the wall in it: both must pass, and the worse ratio is the worst. */
export function withWall(codeCheck, wall) {
  if (!codeCheck || wall?.status !== 'OK') return codeCheck;
  const { item } = wall;
  return { pass: codeCheck.pass && item.pass, worst: item.ratio > codeCheck.worst.ratio ? item : codeCheck.worst, wall: item };
}

export const NOZZLE_WALL_TITLE = 'Own wall';

/** The wall as checked: "5.18 mm (8.18 mm less 3.00 mm corrosion)". `length` writes a length in mm with its unit. */
export const wallText = (w, length) => `${length(w.t)}${w.corrosion > 0 ? ` (${length(w.nominal)} less ${length(w.corrosion)} corrosion)` : ''}`;

/** The caution while nothing is taken off the attachment's wall though the shell corrodes, with what the shell's allowance would do; else ''. */
export function uncorrodedText(w, length) {
  const x = w?.uncorroded;
  if (!x) return '';
  const word = (item) => (item.pass ? 'passes' : 'FAILS');
  const then = !x.item ? 'With that taken off it too, no wall would be left.'
    : `With that taken off it too, its ratio would be ${x.item.ratio.toFixed(2)} (${word(x.item)}), not ${w.item.ratio.toFixed(2)}.`;
  return `The ${w.noun}'s wall is checked at its full ${length(w.nominal)}: no corrosion allowance is entered for it, while the shell's is ${length(x.shell)}. ${then}`;
}

/** What to know about the check, or why there is none: plain-language lines. */
export function wallNotes(wall) {
  if (wall.status === 'NO_S') return [`Not checked: enter the shell's allowable stress S too. The ${wall.noun}'s wall is part of the code check, which is off without it.`];
  return [
    `An ordinary section check of the ${wall.noun} as a beam where it meets the shell, not a WRC 537 rule. The highest bending, shear and torsion are taken at one point, the safe side${wall.noun === 'nozzle' ? '; the pressure\'s own end pull is taken both with and without, whichever is worse' : '. A trunnion is taken to hold no pressure'}.`,
    'Bending and thermal loads are held to S too, with no 1.5·S and no secondary range: the strict side (judgement).',
    'Not included: the extra local bending right at the joint (use FE), stress concentration, buckling and the weld.',
  ];
}

/** What the lines saying that the attachment's stresses are not calculated add: the fillet's peak, the wall's check. */
export function attachmentExceptions(side, wall) {
  const peak = attachmentSideException(side);
  return wall?.status === 'OK' ? `${peak || ', apart from'}${peak ? ' and' : ''} the section check of the ${wall.noun}'s own wall` : peak;
}
