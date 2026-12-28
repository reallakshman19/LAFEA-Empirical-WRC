/**
 * Which row of ASME VIII-2 Part 5, Table 5.6 (examples of stress classification) each junction of the app is put in
 * (roadmap 1.2). The owner confirmed these rows on 2026-12-22, before they were coded. The words are the app's own short
 * names, not the code's text. The owner named the 2025 edition on 2026-12-23; nobody has checked the names against the
 * printed table yet, and the page says so.
 * A row gives the class of the membrane and of the bending stress. Where a junction is not named by the table, `analogy`
 * says so, and the page says it with every result.
 */
export const TABLE_5_6_SOURCE = 'ASME BPVC Section VIII Division 2, 2025 edition, Part 5, Table 5.6; rows confirmed by the owner 2026-12-22, their names not yet checked against the printed table';

/** Where the limits at a pad's edge on the WRC 537 tab come from (the owner's choice of 2026-12-28), in the app's own words. */
export const PAD_EDGE_SOURCE = 'ASME VIII-2, 2025 edition, Part 5, Table 5.6, the row for a shell near a nozzle, used at a pad\'s edge by analogy; not yet compared with the printed table';

const row = (component, location, origin, membrane, bending) => Object.freeze({ component, location, origin, membrane, bending });
export const TABLE_5_6_ROWS = Object.freeze({
  GENERAL_PRESSURE: row('Cylindrical or spherical shell', 'shell plate remote from discontinuities', 'internal pressure', 'PM', null),
  NEAR_OPENING: row('Any shell or head', 'near nozzle or other opening', 'external load or moment, or internal pressure', 'PL', 'Q'),
  SHELL_JUNCTION: row('Cylindrical shell', 'junction with head or flange', 'internal pressure or mechanical load', 'PL', 'Q'),
  THERMAL: row('Any shell or head', 'any location', 'temperature difference between shell and head', 'Q', 'Q'),
});

const junction = (name, rowId, analogy = '') => Object.freeze({ name, rowId, row: TABLE_5_6_ROWS[rowId], analogy });
const ATTACHMENT_ANALOGY = 'by analogy: the table names no row for a welded attachment, so the row for a nozzle is used';
export const JUNCTIONS = Object.freeze({
  NOZZLE_SHELL: junction('Nozzle, shell side', 'NEAR_OPENING'),
  WELDED_ATTACHMENT: junction('Welded attachment, shell side', 'NEAR_OPENING', ATTACHMENT_ANALOGY),
  PAD_EDGE: junction('Pad edge, shell side', 'NEAR_OPENING', ATTACHMENT_ANALOGY),
  SKIRT_MECHANICAL: junction('Skirt to head, mechanical load or pressure', 'SHELL_JUNCTION'),
  SKIRT_THERMAL: junction('Skirt to head, thermal', 'THERMAL'),
});

/** What the app does not put in a category, and why (the owner's choice, 2026-12-22). */
export const NOT_CLASSIFIED = Object.freeze({
  NOZZLE_NECK: 'The nozzle neck is not classified: the shell FE models the nozzle as a near-rigid plug, so it has no neck wall.',
  BARE_PIPE: 'A bare pipe on a bearing is not classified: it has no junction.',
});

/** A row in one line: 'Any shell or head: near nozzle or other opening (external load…); membrane PL, bending Q'. */
export function rowWords({ component, location, origin, membrane, bending }) {
  return `${component}: ${location} (${origin}); membrane ${CLASS_WORDS[membrane]}${bending ? `, bending ${CLASS_WORDS[bending]}` : ''}`;
}
export const CLASS_WORDS = Object.freeze({ PM: 'Pm', PL: 'PL', PB: 'Pb', Q: 'Q' });
