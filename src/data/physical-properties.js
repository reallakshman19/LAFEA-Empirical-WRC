/**
 * Elastic modulus, thermal expansion and Poisson's ratio (docs/ENGINEERING-DATABASE.md): ASME BPVC Section II Part D,
 * 2023 Edition, Metric, read from the owner's licensed copy. Only the rows the tabs offer. Its Subpart 2 (p. 1115)
 * calls these values typical, neither average nor minimum, and permits linear interpolation between temperatures.
 * E is in 10³ MPa; B is the mean coefficient from 20 °C to the temperature, 10⁻⁶ /°C (TE-1's General Note, p. 1120).
 */
const freeze = (o) => { Object.values(o).forEach((v) => { if (v && typeof v === 'object') freeze(v); }); return Object.freeze(o); };
const TM1_T = [-200, -125, -75, 25, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700];
const TM4_T = [...TM1_T, 750];
/** 20, 50, then every 25 °C. */
const TE_T = [20, 50, ...Array.from({ length: 31 }, (_, i) => 75 + 25 * i)];

export const PHYSICAL_SOURCE = Object.freeze({ standard: 'ASME BPVC II-D (metric)', edition: '2023' });

export const MODULUS_ROWS = freeze({
  carbon30: { table: 'Table TM-1', page: 1148, row: 'carbon steels with C ≤ 0.30%', T: TM1_T, E: [216, 212, 209, 202, 198, 195, 192, 189, 185, 179, 171, 162, 151, 137] },
  carbonOver30: { table: 'Table TM-1', page: 1148, row: 'carbon steels with C > 0.30%', T: TM1_T, E: [215, 211, 207, 201, 197, 194, 191, 188, 183, 178, 170, 161, 149, 136, 121] },
  groupC: { table: 'Table TM-1', page: 1148, row: 'Material Group C', T: TM1_T, E: [218, 213, 210, 204, 200, 197, 193, 190, 186, 183, 179, 174, 169, 164, 157, 150, 142] },
  groupG: { table: 'Table TM-1', page: 1148, row: 'Material Group G', T: TM1_T, E: [209, 204, 201, 195, 189, 186, 183, 179, 176, 172, 169, 165, 160, 156, 151, 146, 140] },
  groupH: { table: 'Table TM-1', page: 1148, row: 'Material Group H', T: TM1_T.slice(2), E: [209, 200, 194, 190, 186, 183, 180, 177, 174, 172] },
  groupJ: { table: 'Table TM-1', page: 1148, row: 'Material Group J', T: TM1_T, E: [214, 209, 205, 197, 191, 187, 184, 180, 176, 172, 168, 164, 161, 157] },
  C70600: { table: 'Table TM-3', page: 1152, row: 'C70600', T: TM1_T, E: [131, 129, 127, 124, 121, 119, 117] },
  N06625: { table: 'Table TM-4', page: 1153, row: 'N06625', T: TM4_T, E: [222, 216, 213, 207, 202, 199, 197, 194, 191, 189, 186, 183, 180, 176, 172, 169, 164, 160] },
  N10276: { table: 'Table TM-4', page: 1153, row: 'N10276', T: TM4_T, E: [220, 215, 212, 205, 201, 198, 195, 193, 190, 187, 184, 181, 178, 175, 171, 167, 163, 159] },
  titanium2: { table: 'Table TM-5', page: 1154, row: 'Grade 2 (R50400)', T: [25, 100, 150, 200, 250, 300, 350, 400], E: [107, 103, 101, 97, 93, 88, 84, 80] },
});

export const EXPANSION_ROWS = freeze({
  group1: { table: 'Table TE-1', page: 1116, row: 'Group 1', T: TE_T, B: [11.5, 11.8, 11.9, 12.1, 12.3, 12.4, 12.6, 12.7, 12.9, 13.0, 13.2, 13.3, 13.4, 13.6, 13.7, 13.8, 14.0, 14.1, 14.2, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 15.0, 15.1, 15.1, 15.2, 15.3, 15.3, 15.4, 15.5] },
  group2: { table: 'Table TE-1', page: 1116, row: 'Group 2', T: TE_T, B: [12.6, 12.8, 13.0, 13.1, 13.2, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 14.0, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.6, 14.7, 14.8, 14.8, 14.9, 15.0, 15.0, 15.1, 15.1, 15.2, 15.2, 15.3, 15.3, 15.3, 15.3] },
  group3: { table: 'Table TE-1', page: 1119, row: 'Group 3', T: TE_T, B: [15.3, 15.6, 15.9, 16.2, 16.4, 16.6, 16.8, 17.0, 17.2, 17.4, 17.5, 17.7, 17.8, 17.9, 18.0, 18.1, 18.2, 18.3, 18.4, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9, 19.0, 19.1, 19.2, 19.3, 19.4, 19.4, 19.4, 19.4] },
  group4: { table: 'Table TE-1', page: 1119, row: 'Group 4', T: TE_T, B: [14.7, 15.0, 15.2, 15.4, 15.6, 15.7, 15.9, 16.0, 16.1, 16.3, 16.4, 16.5, 16.6, 16.6, 16.7, 16.8, 16.9, 17.0, 17.1, 17.2, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 18.0, 18.1, 18.2, 18.3, 18.4] },
  N06625: { table: 'Table TE-4', page: 1126, row: 'N06625', T: TE_T, B: [12.0, 12.4, 12.6, 12.8, 12.9, 13.0, 13.1, 13.2, 13.2, 13.2, 13.3, 13.3, 13.3, 13.4, 13.5, 13.5, 13.6, 13.7, 13.8, 14.0, 14.1, 14.2, 14.3, 14.5, 14.6, 14.8, 14.9, 15.0, 15.1, 15.3, 15.4, 15.6, 15.7] },
  N10276: { table: 'Table TE-4', page: 1130, row: 'N10276', T: TE_T, B: [10.8, 11.0, 11.2, 11.4, 11.6, 11.7, 11.9, 12.0, 12.2, 12.4, 12.5, 12.6, 12.8, 12.9, 13.0, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 14.0, 14.1, 14.2, 14.3, 14.3, 14.4, 14.5, 14.6, 14.6] },
  titanium2: { table: 'Table TE-5', page: 1133, row: 'Grade 2', T: TE_T.slice(0, 17), B: [8.3, 8.4, 8.5, 8.5, 8.6, 8.6, 8.6, 8.7, 8.7, 8.7, 8.8, 8.8, 8.8, 8.9, 8.9, 9.0, 9.2] },
});

const NO_NU = 'Table PRD\'s nickel, copper and titanium rows are not on the page the database has: type ν.';
/** What each material is called in the tables. A string in place of a row says why the database gives no value. */
export const MATERIALS = freeze({
  'Carbon steel, C ≤ 0.30%': { group: 'Carbon and low alloy steel', E: 'carbon30', B: 'group1', nu: [0.3, 'carbon steels'] },
  'Carbon steel, C > 0.30%': { group: 'Carbon and low alloy steel', E: 'carbonOver30', B: 'group1', nu: [0.3, 'carbon steels'] },
  '1Cr–1/2Mo': { group: 'Carbon and low alloy steel', E: 'groupC', B: 'group1', nu: [0.3, '1/2Cr to 1 1/4Cr steels'] },
  '1 1/4Cr–1/2Mo–Si': { group: 'Carbon and low alloy steel', E: 'groupC', B: 'group1', nu: [0.3, '1/2Cr to 1 1/4Cr steels'] },
  '18Cr–8Ni': { also: '304, 304L', group: 'Stainless steel', E: 'groupG', B: 'group3', nu: [0.31, 'high alloy steels, 300 series'] },
  '16Cr–12Ni–2Mo': { also: '316, 316L', group: 'Stainless steel', E: 'groupG', B: 'group3', nu: [0.31, 'high alloy steels, 300 series'] },
  '22Cr–5Ni–3Mo–N': { also: 'S31803', group: 'Stainless steel', E: 'groupH', B: 'group2', nu: [0.31, 'high alloy steels, duplex'] },
  '25Cr–7.5Ni–3.5Mo–N–Cu–W': { also: 'S32760', group: 'Stainless steel', E: 'groupH', refused: { B: 'Table TE-1 does not list 25Cr–7.5Ni–3.5Mo–N–Cu–W: type α.' }, nu: [0.31, 'high alloy steels, duplex'] },
  '20Cr–18Ni–6Mo': { also: 'S31254', group: 'Stainless steel', E: 'groupJ', B: 'group4', nu: [0.31, '5–7% Mo stainless, S31254'] },
  N06625: { group: 'Nickel, copper and titanium alloys', E: 'N06625', B: 'N06625', refused: { nu: NO_NU } },
  N10276: { group: 'Nickel, copper and titanium alloys', E: 'N10276', B: 'N10276', refused: { nu: NO_NU } },
  C70600: { group: 'Nickel, copper and titanium alloys', E: 'C70600', refused: { B: 'Table TE-3 gives 90Cu–10Ni at 275 °C only: type α.', nu: NO_NU } },
  'Titanium Grade 2': { also: 'R50400', group: 'Nickel, copper and titanium alloys', E: 'titanium2', B: 'titanium2', refused: { nu: NO_NU } },
});
