/**
 * Bare pipe on a bearing, the validation suite's cases (roadmap R5.2, docs/BARE-PIPE-RECORD.md criteria B1, B2).
 * Every expected value is copied from its source; the tolerance covers its printed rounding, or is the method's own
 * criterion set before its first run (B2), and is never set from this app's output. The layout (id, label, source,
 * inputs, checks with expected, tolerance and unit) is 3D_Converters' validation suites', for R5.4. Pure data.
 */
export const BARE_PIPE_SUITE_CASES = Object.freeze([
  Object.freeze({
    id: 'CRF-WORKBOOK',
    kind: 'WORKBOOK',
    label: 'The workbook\'s example: 4 in pipe, wall 3.05 mm, bearing 100 × 1.778 mm, 1,000 N, Sh 138 MPa',
    source: 'Owner\'s CRF workbook "Bare Pipe - Local Loading" (Stress tool box, Pipe Shell Indentation), cached results',
    inputs: Object.freeze({ R: 57.15, Tnom: 3.05, tolerance: 0, corrosion: 0, padThickness: 0, padTolerance: 0, length: 100, width: 1.778, load: 1000, Sh: 138 }),
    checks: Object.freeze([
      { key: 'f', label: 'f = F / 2(L + W)', unit: 'N/mm', expected: 4.9126530291418575, tolerance: 1e-9, relative: true },
      { key: 'S', label: 'S = 1.17 f √R / t^1.5', unit: 'MPa', expected: 8.15756066099691, tolerance: 1e-9, relative: true },
      { key: 'allowable', label: '0.67 × Sh', unit: 'MPa', expected: 92.46, tolerance: 1e-9, relative: true },
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: 'PINCHED-CYLINDER',
    kind: 'SERIES',
    label: 'Pinched cylinder with end diaphragms: R 300, L 600, t 3, E 3e6, ν 0.3, two opposite unit loads',
    source: 'MacNeal and Harder (1985), reference deflection 1.8248e-5 (Belytschko et al. 1985); 3 % is the criterion set before the first run of the series (PR 96)',
    inputs: Object.freeze({ R: 300, t: 3, Lp: 600, E: 3e6, nu: 0.3, m: 801, n: 800 }),
    checks: Object.freeze([
      { key: 'w', label: 'Radial deflection under a load', unit: 'length units', expected: 1.8248e-5, tolerance: 0.03, relative: true },
    ].map(Object.freeze)),
  }),
]);
