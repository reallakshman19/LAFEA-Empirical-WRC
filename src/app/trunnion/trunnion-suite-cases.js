/**
 * Pipe trunnion, the validation suite's cases (roadmap R5.1, docs/TRUNNION-RECORD.md criteria T1 to T6).
 *
 * Every expected value is copied from its source at the precision the source prints; the tolerance covers that
 * rounding (half a unit in the last printed digit) and is never set from this app's output. Each case says what it
 * checks, where its numbers come from, and its inputs. Kinds:
 *  - WELD_RING: the ring of fillet weld at the pipe (trunnion-weld.js), against the owner's TRN-001 hand calcs
 *    VR-01 to VR-03 (synthetic weld limits, 6 mm leg, a single transverse force 500 mm from the weld).
 *  - MEMBER: the trunnion's own section and stress (trunnion-kellogg.js trunnionSection), against the elbow trunnion
 *    benchmark R01's independent arithmetic and the CRF Rev A workbook's cached result.
 *  - LINE_LOADS: Kellogg's line loads on the round weld line and at the pad's edge, against the CRF Rev A workbook's
 *    cached results (its full precision).
 *  - KELLOGG_ALONG: the line loads and the 1.17 bending term along the pipe, SL = 1.17 (fL + 1.5 fA) √R / t^1.5 with
 *    pressure off, which Kellogg 3810 and the owner's second CRF trunnion workbook share; against that workbook's
 *    cached results. Where the workbook differs from Kellogg 3810 (the method the owner chose) is in
 *    docs/PIPE-TRUNNION.md, and its own conventions are checked in scripts/wrc-pipe-trunnion-suite-check.mjs (T12).
 * The layout (id, label, source, inputs, checks with expected, tolerance and unit) is the one 3D_Converters' validation
 * suites use, so R5.4 can load these cases there. Pure data.
 */

const ring = (id, label, Dw, section, cs, ss) => Object.freeze({
  id,
  kind: 'WELD_RING',
  label,
  source: `TRN-001 ${id} hand calculation (Rev B, 24 Nov 2026), sections 4 to 7`,
  inputs: Object.freeze({ trunnionDiameter: Dw, leg: 6, arm: 500, limits: Object.freeze({ CS: { normal: 40, shear: 30, equivalent: 45 }, SS: { normal: 30, shear: 22.5, equivalent: 33.75 } }) }),
  checks: Object.freeze([
    { key: 'a', label: 'Throat a = s / √2', unit: 'mm', expected: 4.242640687, tolerance: 5e-10 },
    { key: 'A', label: 'Throat area A = π·Dw·a', unit: 'mm²', expected: section.A, tolerance: 5e-7 },
    { key: 'I', label: 'Ring I = π·a·r³', unit: 'mm⁴', expected: section.I, tolerance: 5e-6 },
    { key: 'Z', label: 'Ring Z = I / r', unit: 'mm³', expected: section.Z, tolerance: 5e-7 },
    { key: 'J', label: 'Polar J = 2·I', unit: 'mm⁴', expected: section.J, tolerance: 5e-6 },
    ...['CS', 'SS'].flatMap((m) => {
      const e = m === 'CS' ? cs : ss;
      return [
        { key: `${m}.bending`, label: `${m}: load at the bending limit`, unit: 'kN', expected: e.bending, tolerance: 5e-9 },
        { key: `${m}.shear`, label: `${m}: load at the shear limit`, unit: 'kN', expected: e.shear, tolerance: 5e-9 },
        { key: `${m}.combined`, label: `${m}: load at the combined limit`, unit: 'kN', expected: e.combined, tolerance: 5e-9 },
        { key: `${m}.sigmaB`, label: `${m}: σb at that load`, unit: 'MPa', expected: m === 'CS' ? 40 : 30, tolerance: 5e-7 },
        { key: `${m}.tau`, label: `${m}: τ at that load`, unit: 'MPa', expected: e.tau, tolerance: 5e-7 },
        { key: `${m}.sigmaEq`, label: `${m}: σeq at that load`, unit: 'MPa', expected: e.sigmaEq, tolerance: 5e-7 },
      ];
    }),
  ].map(Object.freeze)),
});

export const TRUNNION_SUITE_CASES = Object.freeze([
  ring('VR-01', 'Weld ring, trunnion 3 in (88.9 mm) on a 4 in pipe', 88.9,
    { A: 1184.916880, I: 1170580.86651, Z: 26334.777649, J: 2341161.73302 },
    { bending: 2.106782212, shear: 35.547506388, combined: 2.363136699, tau: 1.778000, sigmaEq: 40.118373 },
    { bending: 1.580086659, shear: 26.660629791, combined: 1.772352524, tau: 1.333500, sigmaEq: 30.088780 }),
  ring('VR-02', 'Weld ring, trunnion 8 in (219.1 mm) on a 10 in pipe', 219.1,
    { A: 2920.306955, I: 17523597.56607, Z: 159959.813474, J: 35047195.13213 },
    { bending: 12.796785078, shear: 87.609208658, combined: 14.144016837, tau: 4.382000, sigmaEq: 40.713705 },
    { bending: 9.597588808, shear: 65.706906493, combined: 10.608012627, tau: 3.286500, sigmaEq: 30.535279 }),
  ring('VR-03', 'Weld ring, trunnion 10 in (273.0 mm) on a 12 in pipe', 273.0,
    { A: 3638.721126, I: 33898780.85323, Z: 248342.716874, J: 67797561.70647 },
    { bending: 19.867417350, shear: 109.161633791, combined: 21.751199457, tau: 5.460000, sigmaEq: 41.102735 },
    { bending: 14.900563012, shear: 81.871225343, combined: 16.313399593, tau: 4.095000, sigmaEq: 30.827051 }),
  Object.freeze({
    id: 'ELBOW-R01-MEMBER',
    kind: 'MEMBER',
    label: 'Trunnion section, 114.3 × 6.02 tube, 10 kN at 300 mm',
    source: 'Elbow trunnion engineering benchmark R01, "Independent arithmetic reference"',
    inputs: Object.freeze({ outsideDiameter: 114.3, wall: 6.02, arm: 300, loads: Object.freeze({ FA: 0, FL: 10000, FC: 0 }) }),
    checks: Object.freeze([
      { key: 'd', label: 'Inside diameter', unit: 'mm', expected: 102.26, tolerance: 5e-3 },
      { key: 'A', label: 'Area A', unit: 'mm²', expected: 2047.833348, tolerance: 5e-7 },
      { key: 'I', label: 'Second moment I', unit: 'mm⁴', expected: 3010519.498065, tolerance: 5e-7 },
      { key: 'Z', label: 'Section modulus Z', unit: 'mm³', expected: 52677.506528, tolerance: 5e-7 },
      { key: 'bending', label: 'Bending stress at the root', unit: 'MPa', expected: 56.950304, tolerance: 5e-7 },
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: 'REVA-MEMBER',
    kind: 'MEMBER',
    label: 'Trunnion stress, CRF Rev A workbook example (168.275 × 10.97; ML 2,400 N·m, MC 3,000 N·m, FA 10 kN)',
    source: 'Owner\'s CRF trunnion workbook "Pipe Trunnion Calculation, Rev A", its example (cached result)',
    inputs: Object.freeze({ outsideDiameter: 168.275, wall: 10.97, arm: 0, loads: Object.freeze({ FA: 10000, FL: 0, FC: 0, ML: 2400000, MC: 3000000 }) }),
    checks: Object.freeze([
      { key: 'S', label: 'Trunnion stress, bending + axial', unit: 'MPa', expected: 21.028, tolerance: 5e-4 },
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: 'REVA-LINE-LOADS',
    kind: 'LINE_LOADS',
    label: 'Kellogg line loads at the weld (r 84.1375 mm) and the pad\'s edge (r 172.1375 mm), CRF Rev A example',
    source: 'Owner\'s CRF trunnion workbook "Pipe Trunnion Calculation, Rev A", its example (cached results, full precision)',
    inputs: Object.freeze({ radii: Object.freeze({ weld: 84.1375, pad: 172.1375 }), loads: Object.freeze({ ML: 2400000, MC: 3000000, FA: 10000 }) }),
    checks: Object.freeze([
      { key: 'weld.fA', label: 'fA at the weld', unit: 'N/mm', expected: 18.91605325709646, tolerance: 1e-9, relative: true },
      { key: 'weld.fL', label: 'fL at the weld', unit: 'N/mm', expected: 107.91508617924589, tolerance: 1e-9, relative: true },
      { key: 'weld.fC', label: 'fC at the weld', unit: 'N/mm', expected: 134.89385772405734, tolerance: 1e-9, relative: true },
      { key: 'pad.fA', label: 'fA at the pad\'s edge', unit: 'N/mm', expected: 9.24580309879575, tolerance: 1e-9, relative: true },
      { key: 'pad.fL', label: 'fL at the pad\'s edge', unit: 'N/mm', expected: 25.78163089054948, tolerance: 1e-9, relative: true },
      { key: 'pad.fC', label: 'fC at the pad\'s edge', unit: 'N/mm', expected: 32.22703861318685, tolerance: 1e-9, relative: true },
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: 'CRF-B-ALONG',
    kind: 'KELLOGG_ALONG',
    label: 'Kellogg line loads and bending along the pipe, 16 in trunnion on a 20 in pipe with a 12.7 mm pad (second CRF workbook example)',
    source: 'Owner\'s second CRF trunnion workbook (Enhanced stress report sample; Kellogg, Design of Piping Systems), its example (cached results)',
    inputs: Object.freeze({ R: 254, t: 25.4, r: 203.2, loads: Object.freeze({ ML: 30464000, MC: 6272000, FA: 7500 }) }),
    checks: Object.freeze([
      { key: 'fL', label: 'fL = ML/(π r²)', unit: 'N/mm', expected: 234.84950372540823, tolerance: 1e-9, relative: true },
      { key: 'fC', label: 'fC = MC/(π r²)', unit: 'N/mm', expected: 48.35136841405463, tolerance: 1e-9, relative: true },
      { key: 'fA', label: 'fA = FA/(2π r)', unit: 'N/mm', expected: 5.874321226324877, tolerance: 1e-9, relative: true },
      { key: 'SLbending', label: 'SL bending, 1.17 (fL + 1.5 fA) √R / t^1.5 (the workbook\'s SL + SA)', unit: 'MPa', expected: 35.49262672553466, tolerance: 1e-9, relative: true },
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: 'CRF-B-MEMBER',
    kind: 'MEMBER',
    label: 'Trunnion bending stress, 406.4 × 12.7, ML 30,464 N·m, MC 6,272 N·m (second CRF workbook example)',
    source: 'Owner\'s second CRF trunnion workbook (Enhanced stress report sample), its example (cached result; bending only, no axial term)',
    inputs: Object.freeze({ outsideDiameter: 406.4, wall: 12.7, arm: 0, loads: Object.freeze({ FA: 7500, FL: 0, FC: 0, ML: 30464000, MC: 6272000 }) }),
    checks: Object.freeze([
      { key: 'bending', label: 'Trunnion bending √(ML² + MC²)/Z', unit: 'MPa', expected: 20.745012522937575, tolerance: 1e-9, relative: true },
    ].map(Object.freeze)),
  }),
]);
