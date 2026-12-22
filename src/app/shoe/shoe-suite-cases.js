/**
 * Pipe shoe, the validation suite's cases (roadmap R5.3, docs/SHOE-RECORD.md criteria S1 to S6).
 *
 * Every expected value is copied from its source at the precision the source gives; the tolerance covers that
 * rounding and is never set from this app's output. The owner's private shoe workbook is not used here. Kinds:
 *  - CRF_OUTLINE, CRF_LINE_LOADS, CRF_PAD_EDGE: the CRF workbook "Welded Shoe Final, Rev A" (the owner's public CRF
 *    repository), its example's cached results at full precision, for what it shares with Kellogg 3810: the outlines
 *    as lines, the line loads, and the stress along the pipe at the pad's edge. Where it differs (X1 to X5) is in
 *    docs/SHOE-RECORD.md and is checked as its own arithmetic in scripts/shoe-record-suite-check.mjs (S7).
 *  - KELLOGG_HAND: a hand calculation of Kellogg 3810's equations on the same geometry, to 9 significant figures.
 *  - KELLOGG_LIMIT: Kellogg 3810 Table B note 1, 30,000 psi.
 *  - WELD_HAND: a hand calculation of Blodgett's weld treated as a line for one web welded all round.
 * The layout (id, label, source, inputs, checks with expected, tolerance and unit) is 3D_Converters' validation
 * suites', for R5.4. Inputs are a pipe-shoe case (shoe-case.js): mm, kN, bar. Pure data.
 */
const CRF_SOURCE = 'CRF workbook "Welded Shoe Final, Rev A" (owner\'s public CRF repository), its example, cached results';
const KELLOGG = 'Kellogg, Design Manual, Piping Mechanical, Subject 3810 (Feb 1996)';
const rel = (key, label, unit, expected, tolerance = 1e-9) => Object.freeze({ key, label, unit, expected, tolerance, relative: true });
const sustained = Object.freeze({ a: 0, b: 1.5 });

/** The CRF example as a case: a 300 mm web with three 100 mm gussets 150 mm apart; 10 kN each way, 100 bar g. */
export const CRF_SHOE_CASE = Object.freeze({
  title: 'CRF example: 168.3 × 12.7 pipe, pad 350 × 140 × 12, web 300 with three 100 mm gussets',
  pipe: { outsideDiameter: 168.3, wall: 12.7, corrosionAllowance: 6, millTolerance: { value: 12.5, unit: '%' } },
  pad: { on: true, width: 140, length: 350, thickness: 12, millTolerance: { value: 12.5, unit: '%' } },
  pressure: 100,
  materials: { Sc: 137.9, Sh: 137.9, shoeS: 137.9 },
  shoe: {
    type: 'E', webLength: 300, gussetLength: 100, plateThickness: 10, height: 100, weldLeg: 6,
    plates: [
      { id: 'web-1', kind: 'web', x: 150, y: 0, length: 300, thickness: 10, faces: 'line' },
      { id: 'gusset-1', kind: 'gusset', x: 0, y: 0, length: 100, thickness: 10, faces: 'line' },
      { id: 'gusset-2', kind: 'gusset', x: 150, y: 0, length: 100, thickness: 10, faces: 'line' },
      { id: 'gusset-3', kind: 'gusset', x: 300, y: 0, length: 100, thickness: 10, faces: 'line' },
    ],
  },
  criteria: { label: 'CRF workbook: 1.5 × Sh, no limit', example: false, cap: '', rules: { SUSTAINED: sustained, THERMAL: Object.freeze({ a: 1.25, b: 0.25 }), OCCASIONAL: sustained, HYDROTEST: sustained, BLAST: sustained, OTHER: sustained } },
  cases: [{ name: 'CRF example', kind: 'SUSTAINED', W: 10, WL: 10, WC: 10, pressure: '' }],
});

/** One web 300 × 10 welded all round (both faces), leg 6, 10 kN each way 100 mm above the pipe. */
export const WELD_HAND_CASE = Object.freeze({
  ...CRF_SHOE_CASE,
  title: 'One web 300 × 10 welded all round, leg 6, 10 kN each way at 100 mm',
  pad: { ...CRF_SHOE_CASE.pad, on: false },
  shoe: { ...CRF_SHOE_CASE.shoe, plates: [{ id: 'web-1', kind: 'web', x: 0, y: 0, length: 300, thickness: 10, faces: 'both' }] },
});

export const SHOE_SUITE_CASES = Object.freeze([
  Object.freeze({
    id: 'CRF-OUTLINE', kind: 'CRF_OUTLINE', label: 'The shoe\'s and the pad\'s outlines as lines', source: CRF_SOURCE, inputs: CRF_SHOE_CASE,
    checks: Object.freeze([
      rel('shoe.IL', 'Shoe I_L (longitudinal)', 'mm³', 6750000), rel('shoe.IC', 'Shoe I_C (circumferential)', 'mm³', 250000),
      rel('shoe.ZL', 'Shoe Z_L = I_L / c_L', 'mm²', 45000), rel('shoe.ZC', 'Shoe Z_C = I_C / c_C', 'mm²', 5000),
      rel('shoe.length', 'Shoe weld length', 'mm', 600),
      rel('pad.IL', 'Pad I_L', 'mm³', 15720833.333333332), rel('pad.IC', 'Pad I_C', 'mm³', 3887333.3333333335),
      rel('pad.ZL', 'Pad Z_L', 'mm²', 89833.33333333333), rel('pad.ZC', 'Pad Z_C', 'mm²', 55533.333333333336),
      rel('pad.length', 'Pad weld length', 'mm', 980),
    ]),
  }),
  Object.freeze({
    id: 'CRF-LINE-LOADS', kind: 'CRF_LINE_LOADS', label: 'Line loads fL = ML·c/I, fC = MC·c/I, fA = W / length', source: CRF_SOURCE, inputs: CRF_SHOE_CASE,
    checks: Object.freeze([
      rel('shoe.fL', 'At the shoe, fL', 'N/mm', 22.22222222222222), rel('shoe.fC', 'At the shoe, fC', 'N/mm', 200),
      rel('shoe.fA', 'At the shoe, fA', 'N/mm', 16.666666666666668),
      rel('pad.fL', 'At the pad\'s edge, fL', 'N/mm', 11.131725417439704), rel('pad.fC', 'At the pad\'s edge, fC', 'N/mm', 18.00720288115246),
      rel('pad.fA', 'At the pad\'s edge, fA', 'N/mm', 10.204081632653061),
    ]),
  }),
  Object.freeze({
    id: 'CRF-PAD-EDGE', kind: 'CRF_PAD_EDGE', label: 'At the pad\'s edge, along the pipe: SL = 1.17 (fL + 1.5 fA) √R / T^1.5 + P R / 2T', source: `${CRF_SOURCE}; the same equation as ${KELLOGG} pp. 1 to 7`, inputs: CRF_SHOE_CASE,
    checks: Object.freeze([
      rel('T', 'Pipe wall less mill tolerance and corrosion, T', 'mm', 5.112499999999999),
      rel('SLbending', 'SL, bending only (pressure 0)', 'MPa', 24.546469659978566),
      rel('SL', 'SL with the pressure stress', 'MPa', 106.84475816853605),
    ]),
  }),
  Object.freeze({
    id: 'KELLOGG-HAND', kind: 'KELLOGG_HAND', label: 'Kellogg 3810 on the CRF example: t = pipe + pad at the shoe, pressure on the pipe\'s own wall', source: `Hand calculation of ${KELLOGG}, p. 1 ¶2, pp. 4 to 7 Table A, pp. 1, 2 and 13 (9 significant figures)`, inputs: CRF_SHOE_CASE,
    checks: Object.freeze([
      rel('shoe.SL', 'At the shoe, SL', 'MPa', 90.5141038, 1e-8), rel('shoe.SC', 'At the shoe, SC', 'MPa', 221.283717, 1e-8),
      rel('shoe.SCthermal', 'At the shoe, SC of a thermal case (no 1.5 on fC)', 'MPa', 203.956654, 1e-8),
      rel('pad.SC', 'At the pad\'s edge, SC', 'MPa', 205.932358, 1e-8),
    ]),
  }),
  Object.freeze({
    id: 'KELLOGG-LIMIT', kind: 'KELLOGG_LIMIT', label: 'The limit on any allowable: 2.4 × Sc with Sc 137.9 MPa', source: `${KELLOGG}, Table B note 1: 30,000 psi`, inputs: Object.freeze({ Sc: 137.9, Sh: 137.9, a: 2.4, b: 0 }),
    checks: Object.freeze([Object.freeze({ key: 'allowable', label: 'Allowable, held to the limit', unit: 'MPa', expected: 206.8427, tolerance: 0.005 })]),
  }),
  Object.freeze({
    id: 'WELD-HAND', kind: 'WELD_HAND', label: 'Weld and section of one web 300 × 10 welded all round', source: 'Hand calculation of Blodgett, Design of Welded Structures (1966) 7.4, the weld as a line: box I = d²(3b + d)/6; throat = leg/√2 (9 significant figures)', inputs: WELD_HAND_CASE,
    checks: Object.freeze([
      rel('weld.Z_L', 'Weld Z_L', 'mm³', 140007.143, 1e-8), rel('weld.Z_C', 'Weld Z_C', 'mm³', 12869.3434, 1e-8),
      rel('weld.A', 'Weld throat area', 'mm²', 2630.43723, 1e-8),
      rel('weld.longitudinal', 'Weld stress, along: ML/Z_L + W/A', 'MPa', 10.9441421, 1e-8), rel('weld.circumferential', 'Weld stress, around: MC/Z_C + W/A', 'MPa', 81.5056912, 1e-8),
      rel('section.Z_L', 'Section Z_L = t·b²/6', 'mm³', 150000, 1e-8), rel('section.Z_C', 'Section Z_C = b·t²/6', 'mm³', 5000, 1e-8),
      rel('section.A', 'Section area', 'mm²', 3000, 1e-8),
      rel('section.longitudinal', 'Section stress, along', 'MPa', 10, 1e-8), rel('section.circumferential', 'Section stress, around', 'MPa', 203.333333, 1e-8),
    ]),
  }),
]);
