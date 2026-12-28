/**
 * Branch connection: the stresses of the moments on it, by ASME B31.3, for the three kinds of load that code keeps apart (review
 * finding T5-02; docs/BRANCH.md section 7). Pure; no DOM. Moments kN·m, forces kN, lengths mm, stresses MPa.
 *
 *  Sustained (320.2, 302.3.5(c)):    SL = √((|Sa| + Sb)² + (2St)²) ≤ Sh, with the pressure's own force in Sa
 *  Occasional (302.3.6(a)):          SL + the same sum for the occasional loads alone ≤ 1.33 Sh
 *  Displacement range (319.4.4, 302.3.5(d)): SE = √((|Sa| + Sb)² + (2St)²) ≤ SA = f(1.25 Sc + 0.25 Sh), f = 20·N^(−1/3), 1 at most
 *    Sb = √((ii·Mi)² + (io·Mo)²) / Z,  St = it·Mt / (2Z),  Sa = ia·F / A
 *
 * B31.3's own pages for these paragraphs are not in hand: the equations are as the sources in docs/BRANCH.md section 7 give them, and the
 * check holds them to the published numbers of B31.3-2006 Appendix S, Example 3. The factors are ASME B31J's (branch-b31j.js, read).
 *
 *  - Sustained index: max(0.75·i, 1), and with Do/T over 50 divided by (1.3 − 0.006·Do/T) (B31J-2023, general note (d)). That
 *    note also allows √i where it is lower; it is not used.
 *  - Walls: i on the nominal walls (B31J). A and Z on the nominal wall less corrosion for sustained and occasional loads, on the
 *    nominal wall for the displacement range. Mill tolerance is in none of them.
 *  - Z is each leg's own pipe's. Table D300's factors go with the older code's effective modulus for a reducing branch, Ze = π·r2²·Ts,
 *    Ts the lesser of T̄h and ii·T̄b.
 *  - The pressure's force is P times the bore's area: the end of a closed pipe. A force typed against it never lowers |Sa| below
 *    either one alone.
 *  - ia: 1 for sustained loads; for the displacement range the out-of-plane i, the safe side.
 *  - One Sh and one Sc for the whole connection: the lower of the two pipes'. A W below 1 lowers Sh too; E does not enter.
 *
 * The verdict: B31J has two editions in use, and they differ. A check passes when it passes with both, fails when it fails with
 * both, and is not settled when they disagree. Table D300 (before B31J) and EPRI TR-110996 stand beside it and never set it.
 *
 * What the engineer reads in their own copy of the codes may be typed in place of the app's (`moments.code`, CODE_VALUES): the limits, the
 * index and the axial factors. The edition of B31J may be chosen too: then it alone sets the verdict and the other stands beside.
 * Blank, everything is as above. What was typed is named in the result (`typed`), the verdict and the record.
 */
import { wallProblems } from '../ui-kit/possible-size.js';
import { B31J_EDITIONS, b31jFactors, b31jProblems } from './branch-b31j.js';
import { b31_3TableD300, epriBranchFactors } from './branch-sif.js';

export const MOMENT_LEGS = Object.freeze([['branch', 'Branch'], ['run', 'Run']]);
export const MOMENT_KINDS = Object.freeze([['sustained', 'Sustained'], ['occasional', 'Occasional'], ['displacement', 'Displacement range']]);
export const MOMENT_ACTIONS = Object.freeze([['Mi', 'In-plane', 'kN·m'], ['Mo', 'Out-of-plane', 'kN·m'], ['Mt', 'Torsion', 'kN·m'], ['F', 'Axial', 'kN']]);
export const OCCASIONAL_FACTOR = 1.33;
export const FULL_F_CYCLES = 8000; // 20·N^(−1/3) is 1 here
const INDEX_FACTOR = 0.75;
/** What may be typed from the engineer's own copy of B31.3: key, name, unit, what a blank one takes, and the paragraph it is in. */
export const CODE_VALUES = Object.freeze([
  Object.freeze({ key: 'sustained', name: 'Sustained limit', unit: '× Sh', own: '1', paragraph: '302.3.5(c)' }),
  Object.freeze({ key: 'occasional', name: 'Occasional limit', unit: '× Sh', own: String(OCCASIONAL_FACTOR), paragraph: '302.3.6(a)' }),
  Object.freeze({ key: 'SA', name: 'Allowable displacement range SA', unit: 'MPa', own: 'f(1.25 Sc + 0.25 Sh)', paragraph: '302.3.5(d)' }),
  Object.freeze({ key: 'index', name: 'Sustained index on moments', unit: '× i', own: `${INDEX_FACTOR}, never below an index of 1`, paragraph: '320.2' }),
  Object.freeze({ key: 'axialSustained', name: 'Sustained index on the axial force', unit: '', own: '1', paragraph: '320.2' }),
  Object.freeze({ key: 'axialRange', name: 'Displacement range, factor on the axial force', unit: '', own: 'the higher bending factor', paragraph: '319.4.4' }),
]);

export const MOMENT_LIMITS = Object.freeze([
  'The moments and forces are typed as the pipe stress analysis gives them at the connection. They are not worked out here, and the branch\'s moments are not carried into the run.',
  'The signs of moments do not matter. The run\'s are those of its worse side.',
  'Stress intensification factors: ASME B31J, Table 1-1, Sketch 2.3 (no pad) or 2.2 (pad), as welded, with the run straight for two diameters each side. No credit for a weld ground to a radius.',
  'B31.3\'s paragraphs 302.3.5, 302.3.6, 319.4.4 and 320.2 were not read in the code itself: the equations come from published descriptions of them (docs/BRANCH.md, section 7). Compare them with your copy of the edition you work to.',
  'Displacement range: B31.3\'s equation (1a) only. Its more liberal (1b), which adds what the sustained stress leaves unused, is not used, nor any f above 1.',
  'Occasional loads: 1.33 Sh. The other limits B31.3 has for high temperature, and its limit on the yield strength, are not checked.',
  'The force on the sustained check has no intensification (B31.3\'s index of 1): a large pull or push on a thin run needs a local stress check, such as the WRC 537 tab.',
  'The lower allowable of the two pipes is used for both. The pad\'s own stress, its welds and the pressure area check are not part of this one.',
]);

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const blank = (v) => !Number.isFinite(num(v));

/** A pipe's metal area, section modulus and bore area. mm. */
export function pipeSection(D, t) {
  const d = D - 2 * t;
  return { A: (Math.PI / 4) * (D ** 2 - d ** 2), Z: ((Math.PI / 32) * (D ** 4 - d ** 4)) / D, bore: (Math.PI / 4) * d ** 2 };
}

/** The older code's effective section modulus of a reducing branch: π·r2²·Ts, Ts the lesser of T̄h and ii·T̄b. */
export const effectiveModulus = (branchD, branchT, runT, ii) => Math.PI * ((branchD - branchT) / 2) ** 2 * Math.min(runT, ii * branchT);

/** √((|Sa| + Sb)² + (2St)²) and its parts. M in kN·m, F in kN; i the factors or indices { inPlane, outOfPlane, torsion, axial }. Zb: another modulus for bending. */
export function combinedStress({ Mi, Mo, Mt, F = 0, Fp = 0 }, i, { A, Z }, Zb = Z) {
  const force = Math.max(Math.abs(F), Math.abs(Fp), Math.abs(F + Fp)) * 1e3;
  const Sa = (i.axial * force) / A;
  const Sb = (Math.hypot(i.inPlane * Mi, i.outOfPlane * Mo) * 1e6) / Zb;
  const St = (i.torsion * Math.abs(Mt) * 1e6) / (2 * Z);
  return { Sa, Sb, St, S: Math.hypot(Sa + Sb, 2 * St) };
}

/** B31.3-2022's stress range factor f for N cycles, never above 1 here; blank gives 1, which holds up to 8,000. */
export const rangeFactor = (N) => (blank(N) ? 1 : Math.min(1, Math.max(0.15, 20 * num(N) ** (-1 / 3))));

/** The sustained index of a factor. DoT: the run's outside diameter over its nominal wall; of: the share of i taken. */
export const sustainedIndex = (i, DoT, of = INDEX_FACTOR) => Math.max(1, of * i) / (DoT > 50 ? 1.3 - 0.006 * DoT : 1);

/** The rows a person has started: [leg, kind]. A row counts from its first number, a 0 too. */
export const startedRows = (moments) => MOMENT_LEGS.flatMap(([leg]) => MOMENT_KINDS.filter(([kind]) => MOMENT_ACTIONS.some(([a]) => !blank(moments?.[leg]?.[kind]?.[a]))).map(([kind]) => [leg, kind]));
export const hasMoments = (moments) => startedRows(moments).length > 0;

const legName = (leg) => MOMENT_LEGS.find(([k]) => k === leg)[1];
const kindName = (kind) => MOMENT_KINDS.find(([k]) => k === kind)[1];
export const rowName = (leg, kind) => `${legName(leg)}, ${kindName(kind).toLowerCase()}`;

/** What is still to be typed for the rows that were started, in words. */
export function missingMoments(moments) {
  const started = startedRows(moments);
  const has = (leg, kind) => started.some(([l, k]) => l === leg && k === kind);
  const out = started.flatMap(([leg, kind]) => MOMENT_ACTIONS.filter(([a]) => a !== 'F' && blank(moments[leg][kind][a])).map(([, name]) => `${rowName(leg, kind)}: ${name.toLowerCase()} moment`));
  for (const [leg] of MOMENT_LEGS) if (has(leg, 'occasional') && !has(leg, 'sustained')) out.push(`${rowName(leg, 'sustained')}: its moments, which the occasional loads add to`);
  if (started.some(([, kind]) => kind === 'displacement') && !(num(moments.Sc) > 0) && blank(moments.code?.SA)) out.push('Cold allowable Sc');
  if (!blank(moments.cycles) && !(num(moments.cycles) > 0)) out.push('Displacement cycles, more than 0');
  return out;
}

const SOURCES = Object.freeze([
  ...B31J_EDITIONS.map((edition) => Object.freeze({ id: `b31j-${edition}`, name: `ASME B31J-${edition}`, governs: true })),
  Object.freeze({ id: 'd300', name: 'B31.3 Table D300 (before B31J)', governs: false }),
  Object.freeze({ id: 'epri', name: 'EPRI TR-110996', governs: false }),
]);
export const MOMENT_SOURCES = SOURCES;

/** Every source's factors on the nominal walls: { id: { branch, run } or null, with why }. */
function factorSets(dims, pad, angle) {
  const d300 = b31_3TableD300({ ...dims, pad });
  const same = { inPlane: d300.inPlane, outOfPlane: d300.outOfPlane, torsion: 1 };
  const epri = epriBranchFactors(dims);
  const noEpri = pad ? 'for a branch without a pad only' : angle < 85 ? 'for a square branch only' : !epri.inRange ? 'outside its range' : '';
  return {
    ...Object.fromEntries(B31J_EDITIONS.map((e) => [`b31j-${e}`, { i: b31jFactors({ ...dims, pad, angle }, e) }])),
    d300: { i: { branch: same, run: same } },
    epri: noEpri ? { why: noEpri } : { i: epri.i },
  };
}

/**
 * The check. Input: { P (MPa), angle, run: { D, T, S, W, c }, branch: { same }, pad: { T } | null, moments: { branch: { sustained: { Mi, Mo, Mt, F },
 * occasional, displacement }, run: { same }, Sc, cycles } }. Returns null when no moment is typed; { ok: false, reasons } when it cannot
 * be worked out; else { ok: true, rows, factors, allowables, verdict, sources (each with `governs`), typed (the CODE_VALUES typed, with their value), edition }. A row: { leg, kind, limit, by: { source: { S, ratio, pass, … } or { why } },
 * stress (the higher of the two editions'), ratio, status 'PASS' | 'FAIL' | 'EDITION', others: [the sources beside it that end the other way] }.
 */
export function branchMoments({ P, angle, run, branch, pad = null, moments }) {
  if (!hasMoments(moments)) return null;
  const pipes = { run, branch };
  const code = moments.code ?? {};
  const own = (key, value) => (blank(code[key]) ? value : num(code[key]));
  const missing = missingMoments(moments);
  if (missing.length) return { ok: false, missing, reasons: [`Input required for the moments: ${missing.join('; ')}. Type 0 for none.`] };
  const reasons = [];
  for (const [key, name] of [['run', 'run'], ['branch', 'branch']]) {
    const p = pipes[key];
    if (!(num(p.D) > 0) || !(num(p.T) > 0)) reasons.push(`Enter the ${name} pipe's outside diameter and nominal wall.`);
    if (!(num(p.S) > 0)) reasons.push(`Enter the ${name} pipe's allowable stress.`);
    if (!(num(p.W) > 0)) reasons.push(`Enter the ${name} pipe's weld strength reduction W.`);
    if (!(num(p.c) >= 0)) reasons.push(`Enter the ${name} pipe's corrosion allowance.`);
    else if (!(num(p.T) - num(p.c) > 0)) reasons.push(`The ${name} pipe has no wall left after its corrosion allowance.`);
  }
  if (!(num(P) >= 0)) reasons.push('Enter the design pressure.');
  if (!(num(angle) > 0 && num(angle) <= 90)) reasons.push('The branch angle must be more than 0 and at most 90 degrees.');
  if (pad && !(num(pad.T) > 0)) reasons.push('Enter the pad\'s thickness.');
  for (const v of CODE_VALUES) if (!blank(code[v.key]) && !(num(code[v.key]) > 0)) reasons.push(`${v.name}: type more than 0, or leave it blank.`);
  reasons.push(...wallProblems(['The run pipe', run.D, run.T], ['The branch pipe', branch.D, branch.T]));
  if (reasons.length) return { ok: false, missing, reasons };
  const dims = { runOutsideDiameter: num(run.D), runWall: num(run.T), branchOutsideDiameter: num(branch.D), branchWall: num(branch.T) };
  const outside = b31jProblems({ ...dims, angle: num(angle) });
  if (outside.length) return { ok: false, missing, outside: true, reasons: outside };

  const sets = factorSets(dims, pad ? { T: num(pad.T) } : null, num(angle));
  const Sh = Math.min(...[run, branch].map((p) => num(p.S) * Math.min(1, num(p.W))));
  const Sc = num(moments.Sc);
  const f = rangeFactor(moments.cycles);
  const allowables = { Sh, Sc, f, SA: own('SA', f * (1.25 * Sc + 0.25 * Sh)), occasional: own('occasional', OCCASIONAL_FACTOR) * Sh };
  const edition = B31J_EDITIONS.includes(code.edition) ? code.edition : '';
  const sources = edition ? SOURCES.map((s) => ({ ...s, governs: s.id === `b31j-${edition}` })) : SOURCES;
  const limits = { sustained: own('sustained', 1) * Sh, occasional: allowables.occasional, displacement: allowables.SA };
  const DoT = dims.runOutsideDiameter / dims.runWall;
  const load = (leg, kind) => Object.fromEntries(MOMENT_ACTIONS.map(([a]) => [a, blank(moments[leg][kind][a]) ? 0 : num(moments[leg][kind][a])]));

  const stressBy = (id, leg, kind) => {
    const i = sets[id].i[leg];
    const range = kind === 'displacement';
    const wall = (p) => num(p.T) - (range ? 0 : num(p.c));
    const section = pipeSection(num(pipes[leg].D), wall(pipes[leg]));
    const index = (v) => (range ? v : sustainedIndex(v, DoT, own('index', INDEX_FACTOR)));
    const used = { inPlane: index(i.inPlane), outOfPlane: index(i.outOfPlane), torsion: index(i.torsion), axial: range ? own('axialRange', Math.max(i.inPlane, i.outOfPlane)) : own('axialSustained', 1) };
    const reducing = id === 'd300' && leg === 'branch' && num(branch.D) < num(run.D);
    const Zb = reducing ? effectiveModulus(num(branch.D), wall(branch), wall(run), i.inPlane) : section.Z;
    const stress = combinedStress({ ...load(leg, kind), Fp: kind === 'sustained' ? (num(P) * section.bore) / 1e3 : 0 }, used, section, Zb);
    return { ...stress, i: used, Z: Zb, A: section.A };
  };
  const rows = startedRows(moments).map(([leg, kind]) => {
    const limit = limits[kind];
    const by = Object.fromEntries(SOURCES.map(({ id }) => {
      if (!sets[id].i) return [id, { why: sets[id].why }];
      const alone = stressBy(id, leg, kind);
      const SL = kind === 'occasional' ? stressBy(id, leg, 'sustained').S : 0;
      const S = alone.S + SL;
      return [id, { ...alone, SL, own: alone.S, S, ratio: S / limit, pass: S <= limit }];
    }));
    const judges = sources.filter((s) => s.governs).map((s) => ({ ...s, ...by[s.id] }));
    const worst = judges.reduce((a, b) => (b.S > a.S ? b : a));
    const passes = judges.filter((s) => s.pass).length;
    const status = passes === judges.length ? 'PASS' : passes ? 'EDITION' : 'FAIL';
    const others = sources.filter((s) => !s.governs && by[s.id].S !== undefined && by[s.id].pass !== worst.pass).map((s) => s.id);
    return { leg, kind, name: rowName(leg, kind), limit, by, governing: worst.id, stress: worst.S, ratio: worst.ratio, status, others };
  });
  const status = rows.some((r) => r.status === 'FAIL') ? 'FAIL' : rows.some((r) => r.status === 'EDITION') ? 'EDITION' : 'PASS';
  const governing = rows.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  const unchecked = MOMENT_LEGS.map(([leg]) => leg).filter((leg) => !rows.some((r) => r.leg === leg));
  return { ok: true, missing, rows, factors: sets, allowables, status, governing, unchecked, DoT, sources, edition, typed: CODE_VALUES.filter((v) => !blank(code[v.key])).map((v) => ({ ...v, value: num(code[v.key]) })) };
}
