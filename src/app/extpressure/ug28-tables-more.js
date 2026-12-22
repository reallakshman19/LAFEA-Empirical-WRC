// More code tables for UG-28 external pressure: Table G for Do/t 150 to 1000, and Table CS-2. Numbers only.
//
// Supplied by the owner (2026-12-20) as CSV, with the source and edition of every row (docs/EXTERNAL-PRESSURE-MORE.md):
//   S4  a Scribd upload of an ASME II-D (metric) 2019 excerpt: Table CS-2, all five metric curves and their E;
//   S1, S5  an Eng-Tips thread and a Scribd upload: a few customary CS-2 points (a cross-check only);
//   S6  a Scribd upload of an ASME II-D (metric) 2015 excerpt: Table G, Do/t 150 to 1000;
//   S7  a Scribd upload of an ASME II-D (metric) 2019 excerpt: Table G, rows S6 cuts off (agrees with S6 where both have a row).
// ASME marks Section II Part D as copyrighted; the owner judged the numeric data public domain (2026-12-20), as for
// ug28-tables.js. That call is the owner's.

export const MORE_TABLE_SOURCES = Object.freeze({
  S1: 'Eng-Tips thread "UG-29 Clarifications": the first CS-2 point at 500 °F',
  S4: 'ASME BPVC II-D (metric) 2019, Table CS-2, via a Scribd upload of the excerpt',
  S5: 'ASME BPVC II-D (customary), edition not stated, Table CS-2 points at 300 and 700 °F, via a Scribd upload',
  S6: 'ASME BPVC II-D (metric) 2015, Table G, via a Scribd upload of the excerpt',
  S7: 'ASME BPVC II-D (metric) 2019, Table G, via a Scribd upload of the excerpt',
});

/**
 * Table G, Do/t 150 to 1000: rows of [L/Do, A, source]. gaps: stretches of L/Do the supplied excerpts do not show
 * (the owner's gaps list). tail: the row stops before L/Do 50 (rows 400 to 1000 where their line leaves the bottom of
 * Figure G; row 250 where the excerpt is cut off). A in a gap or past a tail is not in hand.
 */
export const TABLE_G_HIGH = Object.freeze([
  { doT: 150, gaps: [], tail: false, rows: [[0.05, 0.0338, 'S6'], [0.06, 0.0244, 'S6'], [0.08, 0.0151, 'S6'], [0.10, 0.0108, 'S6'], [0.12, 0.00833, 'S6'], [0.16, 0.00569, 'S6'], [0.2, 0.00431, 'S6'], [0.4, 0.00194, 'S6'], [0.6, 0.00125, 'S6'], [1.0, 0.000726, 'S6'], [2.0, 0.000349, 'S6'], [4.0, 0.000168, 'S6'], [6.0, 0.000108, 'S6'], [8.0, 0.0000787, 'S6'], [10.0, 0.0000619, 'S6'], [12.0, 0.0000553, 'S6'], [16.0, 0.0000510, 'S6'], [20.0, 0.0000498, 'S6'], [40.0, 0.0000489, 'S6'], [50.0, 0.0000489, 'S6']] },
  { doT: 200, gaps: [[2.0, 12.0]], tail: false, rows: [[0.05, 0.0196, 'S6'], [0.06, 0.0143, 'S6'], [0.08, 0.00909, 'S6'], [0.10, 0.00659, 'S6'], [0.14, 0.00421, 'S6'], [0.2, 0.00272, 'S7'], [0.3, 0.00171, 'S7'], [0.5, 0.000976, 'S7'], [0.8, 0.000592, 'S7'], [1.0, 0.000469, 'S7'], [2.0, 0.000227, 'S7'], [12.0, 0.0000338, 'S6'], [14.0, 0.0000309, 'S6'], [16.0, 0.0000295, 'S6'], [20.0, 0.0000283, 'S6'], [40.0, 0.0000275, 'S6'], [50.0, 0.0000275, 'S6']] },
  { doT: 250, gaps: [], tail: true, rows: [[0.05, 0.0129, 'S6'], [0.06, 0.00955, 'S6'], [0.08, 0.00617, 'S6'], [0.10, 0.00452, 'S6'], [0.14, 0.00293, 'S6'], [0.2, 0.00191, 'S6'], [0.4, 0.000881, 'S6'], [0.6, 0.000572, 'S6'], [0.8, 0.000422, 'S6'], [1.0, 0.000335, 'S6'], [2.0, 0.000163, 'S6'], [4.0, 0.0000789, 'S7'], [6.0, 0.0000513, 'S7'], [8.0, 0.0000377, 'S7'], [10.0, 0.0000293, 'S7'], [12.0, 0.0000238, 'S7'], [14.0, 0.0000210, 'S7']] },
  { doT: 300, gaps: [], tail: false, rows: [[0.05, 0.00923, 'S6'], [0.06, 0.00690, 'S6'], [0.08, 0.00452, 'S6'], [0.10, 0.00334, 'S6'], [0.12, 0.00264, 'S6'], [0.2, 0.00143, 'S6'], [0.4, 0.000666, 'S6'], [0.6, 0.000433, 'S6'], [0.8, 0.000321, 'S6'], [1.0, 0.000254, 'S6'], [2.0, 0.000124, 'S6'], [4.0, 0.0000602, 'S6'], [6.0, 0.0000393, 'S6'], [8.0, 0.0000287, 'S6'], [10.0, 0.0000225, 'S6'], [14.0, 0.0000156, 'S6'], [16.0, 0.0000142, 'S6'], [20.0, 0.0000130, 'S6'], [40.0, 0.0000123, 'S6'], [50.0, 0.0000122, 'S7']] },
  { doT: 400, gaps: [[0.08, 0.4]], tail: true, rows: [[0.05, 0.00549, 'S7'], [0.06, 0.00417, 'S7'], [0.08, 0.00278, 'S7'], [0.4, 0.000429, 'S6'], [0.6, 0.000280, 'S6'], [0.8, 0.000207, 'S6'], [1.0, 0.000165, 'S6'], [2.0, 0.0000808, 'S6'], [4.0, 0.0000393, 'S6'], [6.0, 0.0000257, 'S6'], [8.0, 0.0000189, 'S6'], [10.0, 0.0000148, 'S6'], [14.0, 0.0000102, 'S6'], [16.0, 0.00000882, 'S6']] },
  { doT: 500, gaps: [[1.0, 12.0]], tail: true, rows: [[0.05, 0.00370, 'S6'], [0.06, 0.00284, 'S6'], [0.08, 0.00192, 'S6'], [0.10, 0.00145, 'S6'], [0.12, 0.00116, 'S6'], [0.16, 0.000830, 'S6'], [0.2, 0.000645, 'S7'], [0.4, 0.000305, 'S7'], [0.6, 0.000199, 'S7'], [0.8, 0.000148, 'S7'], [1.0, 0.000118, 'S7'], [12.0, 0.00000880, 'S6']] },
  { doT: 600, gaps: [], tail: true, rows: [[0.05, 0.00270, 'S6'], [0.06, 0.00208, 'S6'], [0.08, 0.00142, 'S6'], [0.10, 0.00108, 'S6'], [0.12, 0.000868, 'S6'], [0.16, 0.000624, 'S6'], [0.2, 0.000486, 'S6'], [0.4, 0.000231, 'S6'], [0.6, 0.000151, 'S6'], [0.8, 0.000112, 'S6'], [1.0, 0.0000894, 'S6'], [2.0, 0.0000439, 'S6'], [4.0, 0.0000216, 'S6'], [6.0, 0.0000141, 'S6'], [8.0, 0.0000104, 'S6'], [8.4, 0.00000988, 'S6']] },
  { doT: 800, gaps: [[0.1, 0.6]], tail: true, rows: [[0.05, 0.00165, 'S7'], [0.06, 0.00129, 'S7'], [0.08, 0.000892, 'S7'], [0.10, 0.000682, 'S7'], [0.6, 0.0000980, 'S6'], [0.8, 0.0000728, 'S6'], [1.0, 0.0000580, 'S6'], [2.0, 0.0000286, 'S6'], [4.0, 0.0000140, 'S6'], [5.0, 0.0000112, 'S6'], [5.6, 0.00000992, 'S6']] },
  { doT: 1000, gaps: [], tail: true, rows: [[0.05, 0.00113, 'S6'], [0.06, 0.000891, 'S6'], [0.07, 0.000733, 'S6'], [0.09, 0.000541, 'S6'], [0.12, 0.000388, 'S6'], [0.16, 0.000282, 'S6'], [0.2, 0.000221, 'S6'], [0.4, 0.000106, 'S6'], [0.7, 0.0000596, 'S6'], [1.0, 0.0000414, 'S7'], [2.0, 0.0000204, 'S7'], [4.0, 0.0000101, 'S7'], [4.2, 0.00000957, 'S7']] },
]);

/** Table CS-2 (metric, 2019): for each curve, its temperature (°C), its E (MPa) and rows of [A, B in MPa]. */
export const CS2_TABLE = Object.freeze({
  label: 'CS-2: carbon and low-alloy steel, yield 207 MPa and over (II-D 2019)',
  source: 'S4',
  firstCurveUpTo: true, // the 150 °C curve is labelled "up to 150 °C" on the chart (the agent's reading; confirm)
  temps: [
      { t: 150, E: 200000, rows: [[0.0000176, 1.72], [0.000783, 77.9], [0.000800, 78.6], [0.000900, 81.4], [0.00100, 84.8], [0.00200, 103], [0.00300, 112], [0.00400, 116], [0.00500, 119], [0.0250, 121], [0.100, 121]] },
      { t: 260, E: 186000, rows: [[0.0000194, 1.72], [0.000675, 62.1], [0.000900, 66.5], [0.00100, 68.9], [0.00250, 82.7], [0.00300, 85.5], [0.00800, 97.9], [0.0100, 101], [0.0150, 107], [0.0200, 111], [0.0280, 117], [0.100, 117]] },
      { t: 370, E: 169000, rows: [[0.0000213, 1.72], [0.000564, 46.9], [0.00100, 55.2], [0.00300, 69.6], [0.0100, 83.4], [0.0264, 95.1], [0.100, 95.1]] },
      { t: 425, E: 157000, rows: [[0.0000223, 1.72], [0.000505, 39.4], [0.00100, 49.0], [0.00150, 54.8], [0.00200, 57.9], [0.00300, 61.4], [0.0319, 85.5], [0.100, 85.5]] },
      { t: 480, E: 143000, rows: [[0.0000237, 1.72], [0.000428, 31.0], [0.00100, 41.4], [0.00150, 46.9], [0.00200, 50.7], [0.00300, 54.5], [0.00800, 63.4], [0.0300, 76.5], [0.100, 76.5]] },
  ],
});

/** Customary CS-2 points (partial): kept to cross-check the metric curves, not used to calculate. */
export const CS2_CUSTOMARY_POINTS = Object.freeze([
  { tF: 300, A: 0.0000176, Bpsi: 250, source: 'S5' },
  { tF: 300, A: 0.000783, Bpsi: 11300, source: 'S5' },
  { tF: 500, A: 0.0000194, Bpsi: 250, source: 'S1' },
  { tF: 700, A: 0.0000213, Bpsi: 250, source: 'S5' },
]);
