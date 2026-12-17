/**
 * Decision 25, batch 6c: the pipe shoe's method labels, the same on the screen (shoe-panel.js) and in the report
 * (shoe-report.js). Kept apart so the screen does not load the report code until a report is asked for.
 */
export const KELLOGG_LABEL = 'Kellogg line-load method, checked against Kellogg Subject 3810 page by page: the pressure stress on the pipe\'s own wall; fL and fC always combined, on the safe side';
export const WELD_LABEL = 'Fillet weld all round the plates and the shoe\'s own section, as lines: S = M / Z + W / A, the weld throat the leg ÷ √2';
export const WRC_LABEL = 'WRC 537, the shoe\'s footprint as one stiff rectangular block on the pipe: a second opinion, never a replacement';
export const LIMITS_LABEL = 'Kellogg, the weld and the shoe section (not WRC 537); exact, as every one of these stresses grows with the loads';
export const BENCHMARK_TEXT = 'The Kellogg, weld and section engines reproduce the owner\'s own benchmark workbook (1,916 Kellogg stresses, 1,392 weld values and 308 complete cases), except where the app follows Kellogg Subject 3810 instead: the pressure stress on the pipe\'s own wall, and no allowable above 30,000 psi where the criteria say so, each proved to be the only difference; those benchmarks are private and are not part of this report.';
