/**
 * Phase 6 (PL-10): the project's tables as CSV, for a spreadsheet. Numbers are in the project's display units
 * (SI: mm, MPa; US: in, psi), rounded to 6 significant figures, and each column header names its unit. Text is
 * quoted per RFC 4180. Each file starts with a UTF-8 byte-order mark so spreadsheet programs read σ and ° right.
 *  - vesselSummaryCsv: one row per attachment (its governing WRC 537 result, as in the vessel report's summary);
 *  - stressesCsv:      one row per attachment, load case, location and WRC point (the eight-point tables);
 *  - plateLevelsCsv:   the plate's convergence study, one row per mesh level.
 * Empirical and FE tables are separate files (owner, 2026-11-28). Pure: no DOM.
 */
import { checkVessel } from '../wrc/vessel-model.js';
import { vesselChecks } from '../wrc/vessel-checks.js';
import { roundSig, toDisplay, unitSystem } from '../wrc/wrc-units.js';
import { PLATE_PROBE_QUANTITIES } from '../lafea/plate-labels.js';

export const CSV_BOM = '﻿';

/** One CSV text from rows of cells (the first row is the header). */
export function csvText(rows) {
  const cell = (value) => {
    if (value === null || value === undefined) return '';
    const text = typeof value === 'number' ? (Number.isFinite(value) ? String(value) : '') : String(value);
    return /[",\r\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text;
  };
  return CSV_BOM + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** Parse CSV text back into rows of strings (used by the checks; handles quotes, commas and line breaks). */
export function parseCsv(text) {
  const src = text.startsWith(CSV_BOM) ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i += 1; } else if (ch === '"') quoted = false; else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const num = (kind, stored, u) => roundSig(toDisplay(kind, Number(stored), u), 6);
const nameOf = (c, i) => String(c.attachmentName ?? '').trim() || `#${i + 1}`;

/** One row per attachment: method, position and governing WRC 537 result. */
export function vesselSummaryCsv(vessel) {
  const check = checkVessel(vessel);
  const cases = check.rows.map((r) => r.input);
  const u = unitSystem(cases[0]);
  const methods = vesselChecks(cases, check.rows.map((r) => r.batch)).methods;
  const header = ['Attachment', 'Method', `Along (${u.length})`, 'Around (deg)', `Governing SI (${u.stress})`, 'Point', 'Location', 'Load case', 'Code check', 'Note'];
  const rows = check.rows.map((row) => {
    const c = row.input;
    const gov = row.governing;
    const cc = row.batch.codeCheck;
    const along = c.attachmentStation === '' || c.attachmentStation === null || c.attachmentStation === undefined ? '' : num('length', c.attachmentStation, u);
    return [
      nameOf(c, row.index), methods[row.index].label, along, roundSig(Number(c.attachmentAngle) || 0, 6),
      gov ? num('stress', gov.stressIntensity, u) : '', gov?.location ?? '', gov?.label ?? '', gov?.name ?? '',
      cc ? (cc.pass ? 'pass' : 'FAIL') : '', gov ? '' : 'not calculated: see the stresses file',
    ];
  });
  return csvText([header, ...rows]);
}

/** The eight-point tables: one row per attachment, load case, location (attachment or pad edge) and point. */
export function stressesCsv(vessel) {
  const check = checkVessel(vessel);
  const u = unitSystem(check.rows[0]?.input);
  const s = (mpa) => num('stress', mpa, u);
  // Step E1: on a sphere or head the two directions are tangential (σy, in the circumferential column) and radial (σx).
  const sphere = Boolean(check.rows[0]?.input?.shellType) && check.rows[0].input.shellType !== 'CYLINDER';
  const header = ['Attachment', 'Load case', 'Location', 'Point', sphere ? `Tangential sy (${u.stress})` : `Circumferential (${u.stress})`, sphere ? `Radial sx (${u.stress})` : `Longitudinal (${u.stress})`,
    `Shear (${u.stress})`, `Membrane SI PL (${u.stress})`, `Total SI (${u.stress})`, 'Note'];
  const rows = [];
  for (const row of check.rows) {
    const name = nameOf(row.input, row.index);
    for (const c of row.batch.cases) {
      const r = c.result;
      if (!r.ok) {
        rows.push([name, c.name, '', '', '', '', '', '', '', `not calculated: ${(r.reasons ?? []).map((x) => x.text).join('; ')}`]);
        continue;
      }
      for (const l of r.locations) {
        for (const p of l.result.rows) {
          rows.push([name, c.name, l.label, p.location, s(p.circumferential), s(p.longitudinal), s(p.shear), s(p.membraneIntensity), s(p.stressIntensity), '']);
        }
      }
    }
  }
  return csvText([header, ...rows]);
}

/** The plate's convergence study: { input, summary } from the plate form's last solve. */
export function plateLevelsCsv({ input, summary }) {
  const u = unitSystem(input);
  const isStress = summary.units === 'MPa';
  const label = PLATE_PROBE_QUANTITIES[summary.quantityId]?.label ?? summary.quantityId;
  const header = [`Mesh size h (${u.length})`, `${label} (${isStress ? u.stress : u.length})`];
  const rows = summary.levels.map((l) => [num('length', l.h, u), num(isStress ? 'stress' : 'length', l.value, u)]);
  return csvText([header, ...rows]);
}

/** Every table of the project as [{ name, text }]: the plate's only if it was solved on the current inputs. */
export function projectCsvFiles({ vessel, plateResult = null, baseName = 'project' }) {
  const files = [
    { name: `${baseName}-vessel-summary.csv`, text: vesselSummaryCsv(vessel) },
    { name: `${baseName}-wrc537-stresses.csv`, text: stressesCsv(vessel) },
  ];
  if (plateResult) files.push({ name: `${baseName}-lafea-plate-convergence.csv`, text: plateLevelsCsv(plateResult) });
  return files;
}
