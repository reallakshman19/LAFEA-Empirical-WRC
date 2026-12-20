/**
 * The pipe trunnion's results as HTML, for the screen and for its report (Appendix A step 2 of the 2026-12-20
 * handover). The screen (trunnion-panel.js) shows these same pieces, so the report's numbers are the screen's.
 *
 * The report: title, verdict, inputs with their sources, Kellogg and the trunnion check, WRC 537 for the same
 * trunnion, the shell FE when it was run on these inputs (otherwise a line saying it was not), the limits, and what is
 * judgement. The FE never changes a hand number: the hand part is the same with and without it. Pure: no DOM.
 */
import { SOURCE_WORDS, TRUNNION_FIELDS, normalizeTrunnionCase, runTrunnionCase } from './trunnion-case.js';
import { KELLOGG_ALLOWABLE_CAP, TRUNNION_HAND_LIMITS } from './trunnion-kellogg.js';
import { TRUNNION_FE_LIMITS } from './trunnion-fe.js';
import { trunnionFeComparison } from './trunnion-compare.js';
import { esc, f1, f2, inputsTableHtml, screenReportHtml } from '../report-parts/screen-report.js';

/** The verdict box: Kellogg and the trunnion; WRC 537 where it applies. The FE is a cross-check and never in it. */
export function trunnionVerdictHtml(result) {
  const { kellogg: k, wrc, size } = result;
  const thick = size.Rm / size.T < 5;
  if (!k.ok) return `<div class="shoe__verdict shoe__verdict--bad" data-role="trunnion-verdict">Not calculated: ${k.reasons.map(esc).join(' ')}</div>`;
  const wrcGov = wrc.ok ? wrc.governing : null;
  const wrcWords = wrc.ok ? `WRC 537 governing stress intensity ${f1(wrcGov.stressIntensity)} MPa at ${esc(wrcGov.location)} (screening, see its code check)` : 'WRC 537 does not apply (see below)';
  return `<div class="shoe__verdict ${k.pass ? 'shoe__verdict--ok' : 'shoe__verdict--bad'}" data-role="trunnion-verdict"><strong>${k.pass ? 'Passes' : 'Fails'}</strong> Kellogg and the trunnion check: worst ratio ${f2(k.worst.ratio)} (${esc(k.worst.place === 'TRUNNION' ? 'the trunnion' : k.places.find((p) => p.id === k.worst.place)?.label)}, ${esc(k.worst.stress)}). ${wrcWords}. d/D ${f2(size.dOverD)}, β ${f2(size.beta)}.${thick ? ' <strong>The pipe wall is thick (Rm/T below 5):</strong> Kellogg\'s thin-wall pressure stress and the thin-shell FE are both rough here.' : ''}</div>`;
}

/** Kellogg at the weld and the pad's edge, and the trunnion's own stress. Empty when not calculated. */
export function trunnionHandHtml(result) {
  const { kellogg: k, allowable } = result;
  if (!k.ok) return '';
  return `
        <table class="wrc__table" data-role="kellogg-table"><thead><tr><th>Where</th><th>r</th><th>t (bending)</th><th>T (pressure)</th><th>fL</th><th>fC</th><th>fA</th><th>SL</th><th>SC</th><th>Allowable</th><th>Ratio</th></tr></thead><tbody>
        ${k.places.map((p) => `<tr><td>${esc(p.label)}</td><td>${f1(p.r)}</td><td>${f2(p.t)}</td><td>${f2(p.T)}</td><td>${f1(p.lineLoads.fL)}</td><td>${f1(p.lineLoads.fC)}</td><td>${f1(p.lineLoads.fA)}</td><td>${f1(p.SL)}</td><td>${f1(p.SC)}</td><td>${f1(allowable.value)}</td><td>${f2(Math.max(p.ratioSL, p.ratioSC))}</td></tr>`).join('')}
        <tr><td>The trunnion at the pipe (bending + axial)</td><td colspan="6">ML ${f1(k.moments.ML / 1000)} N·m, MC ${f1(k.moments.MC / 1000)} N·m, FA ${f1(k.moments.FA)} N; Z ${f1(k.trunnion.Z)} mm³</td><td colspan="2">${f1(k.trunnion.S)}</td><td>${f1(k.trunnion.allowable)}</td><td>${f2(k.trunnion.ratio)}</td></tr>
        </tbody></table>
        <p class="wrc__help">Kellogg line loads (N/mm) on the round weld line: fL = ML / (π r²), fC = MC / (π r²), fA = FA / (2π r). SL = 1.17 (fL + 1.5 fA) √R / t^1.5 + P R / 2T; SC = 1.17 (√(fL² + (1.5 fC)²) + 1.5 fA) √R / t^1.5 + P R / T; R = ${f1(k.R)} mm the pipe's outside radius. Pipe allowable ${f1(allowable.raw)} MPa (factor × Sh)${allowable.capped ? `, held to ${KELLOGG_ALLOWABLE_CAP} MPa (Kellogg Table B)` : ''}; trunnion allowable Sh. MPa.</p>
        ${k.notes.map((n) => `<p class="wrc__help"><strong>Note:</strong> ${esc(n)}</p>`).join('')}`;
}

/** WRC 537 for the same trunnion, or why it does not apply. */
export function trunnionWrcHtml(result) {
  const { wrc } = result;
  return wrc.ok
    ? `<table class="wrc__table" data-role="wrc-table"><thead><tr><th>Point</th><th>Around</th><th>Along</th><th>Shear</th><th>Stress intensity</th></tr></thead><tbody>${wrc.rows.map((r) => `<tr><td>${esc(r.location)}</td><td>${f1(r.circumferential)}</td><td>${f1(r.longitudinal)}</td><td>${f1(r.shear)}</td><td>${f1(r.stressIntensity)}</td></tr>`).join('')}</tbody></table>
         <p class="wrc__help">The WRC 537 calculator on the same pipe and trunnion (wall less mill tolerance and corrosion), every direction of the loads tried, the worst shown; with pressure (thin shell), Kn = Kb = 1. At the trunnion ${result.case.pad.on ? '(the pad edge is checked in the WRC 537 tab)' : ''}. MPa.</p>`
    : `<p class="wrc__help" data-role="wrc-refused"><strong>WRC 537 does not cover this trunnion:</strong> ${(wrc.reasons ?? []).map((r) => esc(r.text)).join(' ')} Kellogg and the shell FE still apply.</p>`;
}

/** The shell FE beside Kellogg and at WRC 537's 8 points, for the case `c` (its loads) and the solved meshes. */
export function trunnionFeHtml(c, results) {
  const cmp = trunnionFeComparison(c, runTrunnionCase(c).kellogg, results);
  const last = results.at(-1);
  const two = results.length > 1;
  return `<p class="wrc__help" data-role="trunnion-fe-mesh">Mesh: ${results.map((r) => `${r.mesh.unknowns.toLocaleString('en')} unknowns`).join(', then ')}. Pipe ${f1(last.geometry.L)} mm long; d/D ${f2(last.geometry.dOverD)}, β ${f2(last.geometry.beta)}. MPa.</p>
      <table class="wrc__table" data-role="trunnion-fe-table"><thead><tr><th>Where</th><th>Kellogg, no pressure</th><th>Shell FE hot spot</th><th>FE ÷ Kellogg</th><th>Beam stress taken away</th>${two ? '<th>Change with the mesh</th>' : ''}<th>Read at</th></tr></thead><tbody>
      ${cmp.rows.map((r) => `<tr><td>${esc(r.label)}</td><td>${f1(r.kellogg)}</td><td>${f1(r.fe)}</td><td>${f2(r.ratio)}</td><td>${f1(r.beam)}</td>${two ? `<td>${Number.isFinite(r.change) ? `${(r.change * 100).toFixed(1)} %` : '—'}</td>` : ''}<td>${esc(r.location ?? '—')}</td></tr>`).join('')}
      </tbody></table>
      <p class="wrc__help">With signs, at the weld (beside WRC 537's 8 points; no pressure): the governing stress intensity is ${f1(cmp.governing.signed.stressIntensity)} MPa at ${esc(cmp.governing.location)}.</p>
      <table class="wrc__table" data-role="trunnion-fe-points"><thead><tr><th>Point</th><th>Around</th><th>Along (beam taken away)</th><th>Shear</th><th>Stress intensity</th></tr></thead><tbody>
      ${cmp.points.map((p) => `<tr><td>${esc(p.location)}</td><td>${f1(p.signed.circumferential)}</td><td>${f1(p.signed.longitudinal)}</td><td>${f1(p.signed.shear)}</td><td>${f1(p.signed.stressIntensity)}</td></tr>`).join('')}
      </tbody></table>`;
}

export const TRUNNION_JUDGEMENT = Object.freeze([
  'The pipe\'s local stress limit is a factor times Sh. The default 1.5 is the CRF workbook\'s value; its note says a higher factor needs the engineer\'s justification.',
  'Holding that limit to 30,000 psi (Kellogg Table B) is a choice on the screen.',
  'WRC 537 is run with every direction of the loads tried and the worst shown, and with Kn = Kb = 1: a screening, not the verdict.',
  'The shell FE reads an IIW hot-spot stress at the weld toe and takes the pipe\'s own beam stress away; it is a cross-check and never changes a hand number.',
]);

/**
 * The report page for a trunnion case. feResults: the shell FE's solved meshes when they were run on these inputs'
 * geometry (the screen passes them only then), otherwise null. Options: generatedAt, appVersion.
 */
export function buildTrunnionReportHtml(raw, { feResults = null, generatedAt = new Date(), appVersion = '' } = {}) {
  const c = normalizeTrunnionCase(raw);
  const result = runTrunnionCase(c);
  const k = result.kellogg;
  const choices = (group) => ({
    pad: [['The trunnion sits on a pad', c.pad.on ? 'yes' : 'no']],
    design: [
      ['Hold the pipe allowable to Kellogg\'s 30,000 psi', c.design.cap ? 'yes' : 'no'],
      ['Thermal case (Kellogg drops the 1.5 on fC)', c.design.thermal ? 'yes' : 'no'],
    ],
  }[group] ?? []);
  const groups = [
    { name: 'Pipe', fields: TRUNNION_FIELDS.pipe },
    { name: 'Trunnion', fields: TRUNNION_FIELDS.trunnion },
    { name: 'Pad', choices: choices('pad'), fields: c.pad.on ? TRUNNION_FIELDS.pad : [] },
    { name: 'Pressure and allowable', fields: TRUNNION_FIELDS.design, choices: choices('design') },
    { name: 'Loads at the trunnion\'s end', fields: TRUNNION_FIELDS.loads },
  ];
  return screenReportHtml({
    screen: 'Pipe trunnion',
    title: c.title,
    generatedAt,
    appVersion,
    verdict: { word: !k.ok ? 'NOT CALCULATED' : k.pass ? 'PASS' : 'FAIL', pass: k.ok ? k.pass : false, html: trunnionVerdictHtml(result) },
    inputs: inputsTableHtml(c, groups, result.sources, SOURCE_WORDS),
    hand: `<h2>Hand checks</h2>\n${trunnionHandHtml(result)}\n<h2>WRC 537 for the same trunnion</h2>\n${trunnionWrcHtml(result)}`,
    fe: { heading: 'Shell FE cross-check', html: feResults?.length && k.ok ? trunnionFeHtml(c, feResults) : null },
    limits: [{ heading: 'Hand checks', items: TRUNNION_HAND_LIMITS }, { heading: 'Shell FE', items: TRUNNION_FE_LIMITS }],
    judgement: TRUNNION_JUDGEMENT,
  });
}
