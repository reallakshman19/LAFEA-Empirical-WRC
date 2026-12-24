/**
 * Basic allowable stress S (ksi) of the materials the tabs offer: ASME B31.3-2022, Process Piping, Table A-1 (US
 * customary), from the owner's copy, one row per material, with the printed page of its stresses and its line number.
 * The owner chose this edition and approved publishing these values on 2026-12-24; the pages are not in the repository.
 * docs/ENGINEERING-DATABASE.md says how they are read.
 *
 * `F`: the table's columns (°F); the first is "Min. Temp. to 100". A row stops where the table does, and every row is
 * loaded to 900 °F at most. General Note (c) of the table: use the ksi values or Table A-1M's MPa values, not both, so
 * only the ksi ones are here. Written by hand and compared with the page; scripts/wrc-engineering-db-check.mjs pins it.
 */
export const ALLOWABLE_SOURCE = Object.freeze({ standard: 'ASME B31.3', edition: '2022' });

const F = Object.freeze([100, 200, 300, 400, 500, 600, 650, 700, 750, 800, 850, 900]);
const F50 = Object.freeze([100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600]);
const row = (form, page, line, S, columns = F) => Object.freeze({ form, page, line, F: columns, S: Object.freeze(S) });

/** By the grade's name in a saved case. The two "TP316/316L" names are older than this table: they hold TP316's row. */
export const ALLOWABLE_ROWS = Object.freeze({
  'A106 Gr.B': row('pipe', 175, 31, [20, 20, 20, 19.9, 19, 17.9, 17.3, 16.7, 13.9, 11.4, 8.7, 5.9]),
  'A333 Gr.6': row('pipe', 175, 32, [20, 20, 20, 19.9, 19, 17.9, 17.3, 16.7, 13.9, 11.4, 8.7, 5.9]),
  'A312 TP304': row('pipe', 199, 84, [20, 20, 20, 18.6, 17.5, 16.6, 16.2, 15.8, 15.5, 15.2, 14.9, 14.6]),
  'A312 TP304L': row('pipe', 195, 6, [16.7, 16.7, 16.7, 15.8, 14.7, 14, 13.7, 13.5, 13.3, 13, 12.8, 12.6]),
  'A312 TP316/316L': row('pipe', 197, 62, [20, 20, 20, 19.3, 18, 17, 16.6, 16.3, 16.1, 15.9, 15.7, 15.6]),
  'A312 TP316L': row('pipe', 195, 11, [16.7, 16.7, 16.7, 15.7, 14.8, 14, 13.7, 13.5, 13.2, 12.9, 12.7, 12.4]),
  'A312 S31254': row('pipe', 201, 112, [30, 30, 29.5, 27.3, 25.8, 24.7, 24.3, 24.1, 23.9, 23.7, 23.6]),
  'A790 S31803': row('pipe', 201, 106, [30, 30, 28.9, 27.8, 27.2, 26.9]),
  'A790 S32760': row('pipe', 203, 141, [36.3, 35.9, 34.4, 34, 34, 34]),
  'B444 N06625': row('pipe', 225, 88, [40, 40, 39.6, 39.2, 38.6, 37.8, 37.4, 37, 36.6, 36.3, 36.1, 35.8]),
  'B423 N08825': row('pipe', 221, 33, [23.3, 23.3, 23.3, 23.3, 23.3, 23.3, 23.3, 23.3, 23.2, 23, 22.9, 22.8]),
  'B466 C70600': row('pipe', 215, 18, [8.7, 8.4, 8.2, 8, 7.8, 7.7, 7.5, 7.4, 7.3, 7, 6], F50),
  'B861 Gr.2': row('pipe', 235, 5, [16.7, 15.6, 14.5, 13.3, 12.1, 11.2, 10.3, 9.6, 8.9, 8.2, 7.6], F50),
  'B622 N10276': row('pipe', 223, 57, [27.3, 27.3, 27.3, 27.3, 26.9, 25.2, 24.6, 24, 23.5, 23.1, 22.8, 22.6]),
  'A387 Gr.11 Cl.1': row('plate', 189, 60, [20, 20, 20, 19.6, 18.9, 18.3, 18, 17.6, 17.2, 16.8, 16.4, 13.7]),
  'A516 Gr.60': row('plate', 179, 101, [20, 19.5, 18.9, 18.2, 17.4, 16.4, 15.8, 15.3, 13, 10.8, 8.7, 5.9]),
  'A240 304': row('plate', 205, 174, [20, 20, 20, 18.6, 17.5, 16.6, 16.2, 15.8, 15.5, 15.2, 14.9, 14.6]),
  'A240 304L': row('plate', 203, 152, [16.7, 16.7, 16.7, 15.8, 14.7, 14, 13.7, 13.5, 13.3, 13, 12.8, 12.6]),
  'A240 TP316/316L': row('plate', 205, 170, [20, 20, 20, 19.3, 18, 17, 16.6, 16.3, 16.1, 15.9, 15.7, 15.6]),
  'A240 316L': row('plate', 203, 153, [16.7, 16.7, 16.7, 15.7, 14.8, 14, 13.7, 13.5, 13.2, 12.9, 12.7, 12.4]),
  'B424 N08825': row('plate', 225, 107, [23.3, 23.3, 23.3, 23.3, 23.3, 23.3, 23.3, 23.3, 23.2, 23, 22.9, 22.8]),
  'A283 Gr.C': row('plate', 179, 115, [16.8, 16.8, 16.3, 15.7, 15, 14.1, 13.6, 13.2, 12]),
});
