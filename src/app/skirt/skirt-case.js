/**
 * Vessel skirt: the case (inputs), where each input came from, and the run of the hand checks (skirt-hand.js).
 * Pure: no DOM. Lengths mm, temperatures °C, stresses MPa.
 *
 * The starting case is the sample in the owner's CRF workbook "vessel skirt temp" (CRF-4-1, Enhanced stress report,
 * Sample 1): ambient 25 °C, top of skirt 80 °C, K = 1 (fully insulated), skirt 3,250 mm high, 18 mm wall, carbon steel.
 * Its result, T' = 34.9 °C and a growth of 0.3705 mm, is reproduced (exactly with the workbook's expansion table in
 * scripts/wrc-skirt-hand-check.mjs; here with the mean coefficient of the workbook's carbon-steel table between 70 and
 * 100 °F, 1.15e-5 /°C, which gives 0.3700 mm: the workbook rounds each expansion to 6 decimals before the
 * difference, which makes its 0.3705). The workbook gives no vessel diameter or head: those inputs, used by
 * the FE and the shell estimate only, start at example values marked as such.
 */
import { INSULATION_K, INSULATION_WORDS, finSkirt, shellSkirt, workbookSkirt, finM } from './skirt-hand.js';
import { elasticModulus, materialNote, meanExpansion, physicalMaterialOptions, poissonsRatio, withMaterialFilled } from '../../data/material-choice.js';
import { FIELD_STATES, fieldStates, getPath, inputRequiredText, isBlank, missingInputs, setPath } from '../ui-kit/fields.js';

export const SKIRT_CASE_VERSION = 1;
/** The workbook's carbon-steel table between 70 °F (0) and 100 °F (0.23 in/100 ft): 0.23/1200 over 16.67 °C. */
export const WORKBOOK_CS_ALPHA = 0.23 / 1200 / ((100 - 70) / 1.8);

export const DEFAULT_SKIRT_CASE = Object.freeze({
  version: SKIRT_CASE_VERSION,
  title: 'Vessel skirt',
  design: Object.freeze({ topC: 80, ambientC: 25, S: '', Sps: '' }),
  skirt: Object.freeze({ height: 3250, wall: 18, insulation: 'INSULATED', K: 1 }),
  material: Object.freeze({ composition: '', alpha: WORKBOOK_CS_ALPHA, alphaTop: WORKBOOK_CS_ALPHA, E: 200000, nu: 0.3 }),
  vessel: Object.freeze({ insideRadius: 1000, shellWall: 18, headWall: 18, skirtInsideRadius: 1018, junctionDepth: 18 }),
});

/** The insulation choice: the workbook's three, or a K of your own. */
const INSULATION_OPTIONS = [...Object.entries(INSULATION_WORDS), ['TYPED', 'K typed below']].map(([value, label]) => ({ value, label }));

/** Every input: [path, label, unit, help, kit flags] (src/app/ui-kit/fields.js). */
export const SKIRT_FIELDS = Object.freeze({
  design: [
    ['design.topC', 'Temperature at the top of the skirt T', '°C', 'The workbook takes the vessel\'s design temperature. The FE holds the vessel\'s inside at this temperature.'],
    ['design.ambientC', 'Ambient (installation) temperature Ta', '°C', 'Stress-free temperature, and the air round the skirt.'],
    ['design.S', 'Allowable stress S at temperature (optional)', 'MPa', 'For a screen of the thermal stress range against 3·S, the usual primary-plus-secondary limit (see the sources on the tab). The workbook has no allowable; leave blank for no screen.', { required: false }],
    ['design.Sps', 'Secondary limit S_PS (optional)', 'MPa', 'The limit on the range from your own copy of the code, in place of 3·S.', { required: false }],
  ],
  skirt: [
    ['skirt.insulation', 'Insulation', '', '', { kind: 'select', options: INSULATION_OPTIONS }],
    ['skirt.height', 'Skirt height h', 'mm', 'From the top of the skirt (the weld) to the base.'],
    ['skirt.wall', 'Skirt wall t', 'mm', ''],
    ['skirt.K', 'Insulation constant K', '', 'The workbook\'s K: 1 fully insulated, 1.7 fireproofed, 2.7 not insulated. Pick above, or type your own.'],
  ],
  material: [
    ['material.composition', 'Material', '', '', { kind: 'select', required: false, options: physicalMaterialOptions() }],
    ['material.alpha', 'Mean expansion α for the growth', '1/°C', 'Between Ta and the skirt\'s average temperature T′ (the workbook\'s).'],
    ['material.alphaTop', 'Mean expansion α for the stress', '1/°C', 'FE and shell estimate: between Ta and the top of the skirt, the hottest part.'],
    ['material.E', 'Elastic modulus E', 'MPa', 'FE and shell estimate only. At the temperature of the top of the skirt, where the stress is taken.'],
    ['material.nu', 'Poisson\'s ratio ν', '', 'FE and shell estimate only.'],
  ],
  vessel: [
    ['vessel.insideRadius', 'Vessel inside radius Ri', 'mm', 'Not in the workbook: an example value. FE only.'],
    ['vessel.shellWall', 'Shell wall', 'mm', 'Not in the workbook: an example value. FE only.'],
    ['vessel.headWall', '2:1 head wall', 'mm', 'Not in the workbook: an example value. FE only. At most the gap from Ri to the skirt\'s inside. Follows the shell wall until you type your own.'],
    ['vessel.skirtInsideRadius', 'Skirt inside radius', 'mm', 'Not in the workbook: the example takes the skirt\'s inside on the shell\'s outside (skirt ID = shell OD). FE and shell estimate. Follows Ri and the shell wall until you type your own.'],
    ['vessel.junctionDepth', 'Attachment depth w', 'mm', 'Depth of the solid ring where head, skirt and weld join, below the tangent line. Not in the workbook: the example takes the skirt wall. FE only. Follows the skirt wall until you type your own.'],
  ],
});

export const SOURCE_WORDS = Object.freeze({
  example: 'Example (CRF vessel skirt workbook)',
  insulation: 'The workbook\'s K for this insulation',
  workbookTable: 'Slope of the workbook\'s carbon-steel expansion table (70 to 100 °F)',
  placeholder: 'Placeholder (not from a code table)',
  assumed: 'Example value (not in the workbook)',
});

const ALL_FIELDS = Object.values(SKIRT_FIELDS).flat();
/** The hand check's inputs; the α up to T, E, ν and the vessel's are the shell estimate's and the FE's. */
const HAND_FIELDS = [...SKIRT_FIELDS.design, ...SKIRT_FIELDS.skirt, ...SKIRT_FIELDS.material.filter(([path]) => path === 'material.alpha')];
const SHELL_FIELDS = ALL_FIELDS.filter(([path]) => ['material.alphaTop', 'material.E', 'material.nu', 'vessel.skirtInsideRadius'].includes(path));

const DEFAULT_SOURCE = Object.freeze({
  'design.topC': 'example', 'design.ambientC': 'example', 'skirt.height': 'example', 'skirt.wall': 'example', 'skirt.K': 'example',
  'material.alpha': 'workbookTable', 'material.alphaTop': 'workbookTable', 'material.E': 'placeholder', 'material.nu': 'placeholder',
  'vessel.insideRadius': 'assumed', 'vessel.shellWall': 'assumed', 'vessel.headWall': 'assumed', 'vessel.skirtInsideRadius': 'assumed', 'vessel.junctionDepth': 'assumed',
});

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/**
 * The three sizes that follow others while they still agree with them, as the example's do: { path: { from, value, words } }.
 * Typing one of them breaks the link; typing the followed value again joins it. Nothing is kept in the case for this,
 * so a saved case opens with the sizes it was saved with.
 */
export const SKIRT_FOLLOWS = Object.freeze({
  'vessel.skirtInsideRadius': { from: ['vessel.insideRadius', 'vessel.shellWall'], words: 'the vessel\'s inside radius plus its shell wall (skirt ID = shell OD)' },
  'vessel.headWall': { from: ['vessel.shellWall'], words: 'the shell wall' },
  'vessel.junctionDepth': { from: ['skirt.wall'], words: 'the skirt wall' },
});
const followed = (c, path) => {
  const parts = SKIRT_FOLLOWS[path].from.map((p) => getPath(c, p));
  return parts.some(isBlank) ? '' : Number(parts.reduce((sum, v) => sum + Number(v), 0).toFixed(6));
};
/** True while the size at `path` agrees with the ones it follows (or both are blank). */
export function follows(c, path) {
  const [now, theirs] = [getPath(c, path), followed(c, path)];
  return isBlank(now) || isBlank(theirs) ? isBlank(now) && isBlank(theirs) : Number(now) === theirs;
}

/** A saved or typed case, with anything missing taken from the starting case. */
export function normalizeSkirtCase(raw = {}) {
  const d = DEFAULT_SKIRT_CASE;
  const r = raw && typeof raw === 'object' ? raw : {};
  const skirt = { ...d.skirt, ...(r.skirt ?? {}) };
  if (!['INSULATED', 'FIREPROOFED', 'BARE', 'TYPED'].includes(skirt.insulation)) skirt.insulation = 'TYPED';
  return {
    version: SKIRT_CASE_VERSION,
    title: typeof r.title === 'string' ? r.title.slice(0, 120) : d.title,
    design: { ...d.design, ...(r.design ?? {}) },
    skirt,
    // A case saved with one α used it for the stress too: it keeps its results.
    material: { ...d.material, ...(r.material ?? {}), ...(r.material && !('alphaTop' in r.material) && 'alpha' in r.material ? { alphaTop: r.material.alpha } : {}) },
    vessel: { ...d.vessel, ...(r.vessel ?? {}) },
  };
}

/** The case with K set from its insulation choice (unchanged for 'TYPED'). */
export function withInsulation(c, insulation) {
  const K = INSULATION_K[insulation];
  return { ...c, skirt: { ...c.skirt, insulation, K: K ?? c.skirt.K } };
}

/** The skirt's average temperature T′ by the workbook (°C), or NaN while an input it needs is blank or out of range. */
function averageC(c) {
  const v = { ambientC: num(c.design.ambientC), topC: num(c.design.topC), K: num(c.skirt.K), heightMm: num(c.skirt.height), thicknessMm: num(c.skirt.wall) };
  try { return workbookSkirt({ ...v, expansion: { alpha: 1 } }).meanC; } catch { return NaN; }
}

/** What II-D gives for the material chosen, by path; none when no material is chosen. */
function materialAnswers(c) {
  const material = c.material.composition;
  if (isBlank(material)) return {};
  return {
    'material.alpha': meanExpansion(material, c.design.ambientC, averageC(c)),
    'material.alphaTop': meanExpansion(material, c.design.ambientC, c.design.topC),
    'material.E': elasticModulus(material, c.design.topC),
    'material.nu': poissonsRatio(material),
  };
}

/**
 * The case after one input changed: an insulation choice sets the workbook's K, a typed K is the user's own, and a
 * material fills α, E and ν from II-D, again when the temperatures (or what sets T′) change. The skirt's inside radius, the
 * head wall and the attachment depth follow the walls they start from until they are typed over (SKIRT_FOLLOWS).
 */
export function withSkirtInput(before, path, value) {
  return withMaterialFilled(before, typedInput(before, path, value), path, 'material.composition', materialAnswers);
}
function typedInput(before, path, value) {
  if (path === 'skirt.insulation') return withInsulation(before, value === '' ? 'TYPED' : value);
  const c = structuredClone(before);
  setPath(c, path, value);
  if (path === 'skirt.K') c.skirt.insulation = 'TYPED';
  for (const [at, f] of Object.entries(SKIRT_FOLLOWS)) if (f.from.includes(path) && follows(before, at)) setPath(c, at, followed(c, at));
  return c;
}

/** Where each input came from, by path: { state, text } (the page kit's states). */
export function skirtFieldStates(c) {
  const answers = materialAnswers(c);
  const notes = {
    'skirt.insulation': c.skirt.insulation === 'TYPED' ? 'Not chosen: type K below.' : 'Sets K.',
    'material.composition': materialNote(answers, 'both α, E and ν'),
  };
  const states = fieldStates(ALL_FIELDS, c, {
    database: (path) => (answers[path]?.ok ? answers[path] : null),
    example: (path) => getPath(DEFAULT_SKIRT_CASE, path),
    note: (path) => notes[path] ?? '',
  });
  for (const [path, s] of Object.entries(states)) if (s.state === FIELD_STATES.EXAMPLE) s.text = `Source: ${SOURCE_WORDS[DEFAULT_SOURCE[path]]}`;
  for (const [path, f] of Object.entries(SKIRT_FOLLOWS)) {
    if (states[path].state === FIELD_STATES.TYPED && follows(c, path)) Object.assign(states[path], { state: FIELD_STATES.EXAMPLE, text: `Source: Follows ${f.words}` });
  }
  const K = states['skirt.K'];
  if (K.state === FIELD_STATES.TYPED && INSULATION_K[c.skirt.insulation] === Number(c.skirt.K)) Object.assign(K, { state: FIELD_STATES.EXAMPLE, text: `Source: ${SOURCE_WORDS.insulation}` });
  return states;
}

/** The blank inputs by name; one that is blank only because the size it follows is blank is not named beside it. */
function blankInputs(fields, c) {
  const named = new Set(fields.map(([path]) => path).filter((path) => isBlank(getPath(c, path))));
  return missingInputs(fields.filter(([path]) => !(named.has(path) && SKIRT_FOLLOWS[path]?.from.some((p) => named.has(p)))), c);
}

/** What stops the FE: a blank input it uses, by name. Its own geometry checks are skirt-fe.js's. */
export const feMissingInputs = (c) => blankInputs(ALL_FIELDS, c);

/** The FE input (skirt-fe.js skirtFeSpec). Its one α is the stress's, from Ta to the top; growthWithOwnAlpha() after it. */
export function feSkirtInput(c) {
  return {
    insideRadius: num(c.vessel.insideRadius), shellWall: num(c.vessel.shellWall), headWall: num(c.vessel.headWall),
    skirtWall: num(c.skirt.wall), skirtHeight: num(c.skirt.height), skirtInsideRadius: num(c.vessel.skirtInsideRadius),
    junctionDepth: num(c.vessel.junctionDepth), topC: num(c.design.topC), ambientC: num(c.design.ambientC), K: num(c.skirt.K),
    E: num(c.material.E), nu: num(c.material.nu), alpha: num(c.material.alphaTop),
  };
}

/** An FE result with its growth on the growth's own α (the FE's growth is proportional to the one α it was run with). */
export function growthWithOwnAlpha(result, c) {
  const ratio = num(c.material.alpha) / num(c.material.alphaTop);
  return { ...result, growthMm: result.growthMm * ratio, growthFromMean: result.growthFromMean * ratio };
}

/**
 * The sentence that refuses a skirt standing wholly inside the vessel, or ''. The shell estimate holds the skirt's top to
 * the vessel at the skirt's own radius, and there is no vessel wall there. A skirt flush with the outside of a thinner
 * shell has its inside a little within Ri: that is a real detail, so only the skirt's outside is held to Ri.
 */
export function skirtInsideVessel({ Ri, Rsi, thicknessMm }) {
  if (!(Ri > 0) || !(Rsi + thicknessMm <= Ri)) return '';
  return `The skirt cannot be there: its outside radius, ${Rsi + thicknessMm} mm, is within the vessel's inside radius, ${Ri} mm. Enter the skirt's own inside radius: the vessel's inside radius plus the shell wall when the skirt lines up with the shell's outside.`;
}

/** Runs the hand checks. { ok, reasons, missing, workbook, fin, shell, states }. */
export function runSkirtCase(raw) {
  const c = normalizeSkirtCase(raw);
  const base = { case: c, states: skirtFieldStates(c), missing: blankInputs(ALL_FIELDS, c) };
  const blank = blankInputs(HAND_FIELDS, c);
  if (blank.length) return { ...base, ok: false, reasons: [inputRequiredText(blank)] };
  const v = {
    ambientC: num(c.design.ambientC), topC: num(c.design.topC), K: num(c.skirt.K), heightMm: num(c.skirt.height),
    thicknessMm: num(c.skirt.wall), alpha: num(c.material.alpha), alphaTop: num(c.material.alphaTop), E: num(c.material.E), nu: num(c.material.nu),
    Ri: num(c.vessel.insideRadius), Rsi: num(c.vessel.skirtInsideRadius), S: num(c.design.S), Sps: num(c.design.Sps),
  };
  const reasons = [];
  if (!(v.topC > v.ambientC)) reasons.push('The top of the skirt must be hotter than ambient.');
  if (!(v.heightMm > 0)) reasons.push('The skirt height must be above zero.');
  if (!(v.thicknessMm > 0)) reasons.push('The skirt wall must be above zero.');
  if (!(v.K > 0)) reasons.push('K must be above zero.');
  if (!(v.alpha > 0)) reasons.push('The expansion coefficient must be above zero.');
  if (!isBlank(c.design.Sps) && !(v.Sps > 0)) reasons.push('S_PS must be above zero, or blank.');
  if (reasons.length) return { ...base, ok: false, reasons };
  const workbook = workbookSkirt({ ...v, expansion: { alpha: v.alpha } });
  const fin = finSkirt(v);
  let shell = null;
  const shellBlank = blankInputs(SHELL_FIELDS, c);
  const shellReasons = [];
  if (shellBlank.length) shellReasons.push(inputRequiredText(shellBlank));
  else if (!(v.alphaTop > 0)) shellReasons.push('The expansion coefficient from Ta to T must be above zero.');
  else if (!(v.E > 0)) shellReasons.push('E must be above zero.');
  else if (!(v.nu > 0 && v.nu < 0.5)) shellReasons.push('Enter ν between 0 and 0.5.');
  else if (!(v.Rsi > 0)) shellReasons.push('The skirt inside radius must be above zero.');
  else if (skirtInsideVessel(v)) shellReasons.push(skirtInsideVessel(v));
  if (!shellReasons.length) {
    const radius = v.Rsi + v.thicknessMm / 2;
    const s = shellSkirt({ radius, thickness: v.thicknessMm, E: v.E, nu: v.nu, alpha: v.alphaTop, theta0: v.topC - v.ambientC, m: finM(v.K, v.thicknessMm), height: v.heightMm });
    shell = { radius, beta: s.beta, topBending: s.topBending, topHoop: s.topHoop, semiInfinite: s.semiInfinite };
  }
  const rangeLimit = v.Sps > 0 ? v.Sps : v.S > 0 ? RANGE_FACTOR * v.S : NaN;
  if (shell && Number.isFinite(rangeLimit)) shell.screen = screen(Math.abs(shell.topBending), rangeLimit);
  return { ...base, ok: true, reasons: [], workbook, fin, shell, shellReasons, rangeLimit, rangeWords: v.Sps > 0 ? 'S_PS, typed' : '3·S' };
}

/** The estimate's thermal range as a part of its limit, in words: "0.09 × 3·S", or of the S_PS typed. */
export const screenWords = ({ shell, rangeWords }) => `${shell.screen.ratio.toFixed(2)} × ${rangeWords}`;

/** The primary-plus-secondary range limit used for the screen: 3·S, unless S_PS is typed. */
export const RANGE_FACTOR = 3;
/** Thermal range against its limit: { value, limit, ratio, pass }. */
export function screen(value, limit) {
  return { value, limit, ratio: value / limit, pass: value <= limit };
}

/** FE against the hand numbers: { rows } for the page and the record. */
export function skirtFeComparison(results, hand) {
  const last = results.at(-1);
  const prev = results.length > 1 ? results.at(-2) : null;
  const change = (a, b) => (prev && Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? (a - b) / Math.abs(b) : NaN);
  const top = last.sections[0];
  const half = last.sections[1];
  return {
    last,
    skirtTopC: last.skirtTopC,
    F: { fe: last.F, fin: hand.fin.F, workbook: hand.workbook.F },
    meanC: { fe: last.meanC, fin: hand.fin.meanC, workbook: hand.workbook.meanC },
    growth: { fe: last.growthMm, workbook: hand.workbook.growthMm, fin: hand.fin.growthMm },
    top: { axialBending: top.axial.bending, axialMembrane: top.axial.membrane, mb: top.membranePlusBending, change: change(top.axial.bending, prev?.sections[0].axial.bending) },
    half: { axialBending: half.axial.bending, mb: half.membranePlusBending, change: change(half.membranePlusBending, prev?.sections[1].membranePlusBending) },
    shellTopBending: last.shellTheory.topBending,
    peak: last.peak,
    peakChange: change(last.peak.skirt, prev?.peak.skirt),
    // The thermal range screen: the larger linearised membrane + bending intensity at the skirt's top and half a wall below.
    screen: Number.isFinite(hand.rangeLimit) ? screen(Math.max(top.membranePlusBending, half.membranePlusBending), hand.rangeLimit) : null,
  };
}
