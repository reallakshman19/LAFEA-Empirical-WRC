/**
 * The bare pipe's results as HTML, for the screen and for its report (Appendix A step 2 of the 2026-12-20 handover).
 * The screen (barepipe-panel.js) shows these same pieces, so the report's numbers are the screen's.
 *
 * The report: title, verdict, inputs with their sources, the workbook's check, shell theory for the same bearing,
 * the shell FE when it was run on these inputs (otherwise a line saying it was not), the limits, and what is
 * judgement. The FE never changes a hand number: the hand part is the same with and without it. Pure: no DOM.
 */
import { BARE_PIPE_FIELDS, SOURCE_WORDS, barePipeFeComparison, normalizeBarePipeCase, runBarePipeCase } from './barepipe-case.js';
import { BARE_PIPE_HAND_LIMITS, KELLOGG_RADIAL_FACTOR, WORKBOOK_ALLOWABLE_FACTOR, WORKBOOK_CONSTANT } from './barepipe-hand.js';
import { BARE_PIPE_FE_LIMITS, BARE_PIPE_FE_SIDE_DIAMETERS } from './barepipe-fe.js';
import { esc, f1, f2, f3, inputsTableHtml, screenReportHtml } from '../report-parts/screen-report.js';

export const SHELL_THEORY_LIMITS = Object.freeze([
  'Thin-shell theory (Morley\'s form of Donnell\'s equation), linear elastic, steel E 200,000 MPa and Poisson\'s ratio 0.3: the method behind WRC 107\'s radial-load curves (Bijlaard), here summed directly for the bearing\'s own size.',
  `The same pipe as the FE: the wall less tolerance and corrosion, mean radius, ends held round ${BARE_PIPE_FE_SIDE_DIAMETERS} outside diameters from the bearing; the pipe's beam bending between them taken away.`,
  'An even pressure on the footprint; one wall all round, so not used with a pad.',
  'Checked against published values: the pinched cylinder (within 0.1 %), a load all round a long pipe (0.2 %), and WRC 537\'s curves for a square patch (1 to 3 % round the pipe, 4 to 5 % along it, on a pipe 8 radii long). docs/BARE-PIPE.md.',
]);

/** The verdict box: the workbook check, with shell theory's number beside it. */
export function barePipeVerdictHtml(result) {
  const { hand: h, shell } = result;
  if (!h.ok) return `<div class="shoe__verdict shoe__verdict--bad" data-role="barepipe-verdict">Not calculated: ${h.reasons.map(esc).join(' ')}</div>`;
  const shellWords = shell.ok
    ? ` Shell theory gives ${f1(shell.governing.intensity)} MPa at the ${shell.governing.id === 'CENTRE' ? 'bearing\'s centre' : 'bearing\'s end'} (${f1(shell.governing.intensity / h.S)} times S), mostly bending round the pipe, which the workbook's formula does not include.`
    : '';
  return `<div class="shoe__verdict ${h.pass ? 'shoe__verdict--ok' : 'shoe__verdict--bad'}" data-role="barepipe-verdict"><strong>${h.pass ? 'Passes' : 'Fails'}</strong> the workbook check: S ${f2(h.S)} MPa against ${WORKBOOK_ALLOWABLE_FACTOR} × Sh = ${f2(h.allowable)} MPa (ratio ${f2(h.ratio)}).${shellWords}</div>`;
}

/** The workbook's check, with Kellogg's 1.5 beside it. Empty when not calculated. */
export function barePipeHandHtml(result) {
  const h = result.hand;
  if (!h.ok) return '';
  return `
        <table class="wrc__table" data-role="hand-table"><thead><tr><th>Line</th><th>t</th><th>f</th><th>S</th><th>Allowable</th><th>Ratio</th></tr></thead><tbody>
        <tr><td>The workbook: S = ${WORKBOOK_CONSTANT} f √R / t^1.5</td><td>${f2(h.t)}</td><td>${f3(h.f)}</td><td>${f2(h.S)}</td><td>${f2(h.allowable)}</td><td>${f2(h.ratio)}</td></tr>
        <tr><td>With Kellogg's ${KELLOGG_RADIAL_FACTOR} on a radial line load (comparison only)</td><td>${f2(h.t)}</td><td>${f3(h.f)}</td><td>${f2(h.kellogg.S)}</td><td>${f2(h.allowable)}</td><td>${f2(h.kellogg.ratio)}</td></tr>
        </tbody></table>
        <p class="wrc__help">f = F / 2(L + W), N/mm; t = wall less tolerance and corrosion, plus the pad less its tolerance (mm); R = ${f2(h.R)} mm the outside radius. ${WORKBOOK_CONSTANT} is the long-cylinder ring-load constant 1.5 / [3(1 − ν²)]^¼ = ${f3(h.ringConstant)} at ν 0.3 (Kellogg 3810 p. 1). MPa.</p>`;
}

/** Bijlaard's series for the same bearing, or why it is not used. */
export function barePipeShellHtml(result) {
  const { hand: h, shell } = result;
  return shell.ok
    ? `<table class="wrc__table" data-role="shell-table"><thead><tr><th>Where</th><th>Round, outside</th><th>Along, outside</th><th>Round, inside</th><th>Along, inside</th><th>Stress intensity</th><th>Deflection</th></tr></thead><tbody>
        ${shell.rows.map((r) => `<tr><td>${esc(r.label)}</td><td>${f1(r.out.h)}</td><td>${f1(r.out.x)}</td><td>${f1(r.in.h)}</td><td>${f1(r.in.x)}</td><td>${f1(r.intensity)}</td><td>${f3(r.deflection)} mm</td></tr>`).join('')}
        </tbody></table>
        <p class="wrc__help">Bijlaard's double series, ${shell.terms.m} × ${shell.terms.n} terms, on the pipe the FE uses (mean radius ${f1(shell.spec.Rm)} mm, wall ${f2(shell.spec.T)} mm, ${f1(shell.spec.Lp)} mm long). Signs: + tension. Not a code check: the workbook's limit is for its own S.${h.ok ? ` Stress intensity ÷ workbook S: ${f2(shell.governing.intensity / h.S)}.` : ''} MPa.</p>`
    : `<p class="wrc__help" data-role="shell-refused">${(shell.reasons ?? []).map(esc).join(' ')}</p>`;
}

/** The shell FE's results for the case `c` it was run on, beside the workbook and shell theory. */
export function barePipeFeHtml(c, results) {
  const r = runBarePipeCase(c);
  const cmp = barePipeFeComparison(results, r.hand, r.shell);
  const last = results.at(-1);
  const many = results.length > 1;
  const p = cmp.peak;
  const where = `${f1(p.along)} mm along and ${f1(p.around)} mm round the pipe from the bearing's centre, ${p.surface}${p.onPad ? ', on the pad' : ''}`;
  const pb = cmp.peakBeyondPad;
  return `<p class="wrc__help" data-role="barepipe-fe-mesh">Mesh: ${results.map((x) => `${x.mesh.unknowns.toLocaleString('en')} unknowns`).join(', then ')}. Pipe ${f1(last.geometry.Lp)} mm long, mean radius ${f1(last.geometry.Rm)} mm, wall ${f2(last.geometry.T)} mm. MPa.</p>
      <table class="wrc__table" data-role="barepipe-fe-table"><thead><tr><th>Result</th><th>Shell FE</th><th>÷ workbook S</th><th>÷ shell theory</th>${many ? '<th>Change with the mesh</th>' : ''}</tr></thead><tbody>
      <tr><td>Highest stress intensity (${esc(where)})</td><td>${f1(p.intensity)}</td><td>${f2(cmp.overWorkbook)}</td><td>${f2(cmp.overSeries)}</td>${many ? `<td>${Number.isFinite(cmp.change) ? `${(cmp.change * 100).toFixed(1)} %` : '—'}</td>` : ''}</tr>
      ${pb ? `<tr><td>Highest beyond the pad (${f1(pb.along)} mm along, ${f1(pb.around)} mm round, ${pb.surface})</td><td>${f1(pb.intensity)}</td><td>—</td><td>—</td>${many ? '<td>—</td>' : ''}</tr>` : ''}
      </tbody></table>
      <table class="wrc__table" data-role="barepipe-fe-centre"><thead><tr><th>At the bearing's centre</th><th>Round</th><th>Along (beam taken away)</th></tr></thead><tbody>
      <tr><td>Outside</td><td>${f1(cmp.centre.out.h)}</td><td>${f1(cmp.centre.out.x)}</td></tr>
      <tr><td>Inside</td><td>${f1(cmp.centre.in.h)}</td><td>${f1(cmp.centre.in.x)}</td></tr>
      </tbody></table>
      <p class="wrc__help">At the highest point: membrane round ${f1(p.membrane.h)}, along ${f1(p.membrane.x)}; bending round ${f1(p.bending.h)}, along ${f1(p.bending.x)}. Deflection under the bearing ${f3(cmp.centre.inwardDeflection)} mm. On the benchmarks this FE reads 2 to 16 % below shell theory (docs/BARE-PIPE.md); the workbook's limit, ${f2(cmp.allowable)} MPa, is for its own S.</p>`;
}

export const BARE_PIPE_JUDGEMENT = Object.freeze([
  'The verdict is the CRF workbook\'s own check, S against 0.67 × Sh. The sources of the 0.67 and of the workbook\'s bearing-width table were not found.',
  'Shell theory gives several times the workbook\'s S (mostly bending round the pipe, which the workbook\'s formula leaves out). Whether to keep the workbook\'s formula as the check is the owner\'s decision, still open.',
  'Kellogg\'s 1.5 on a radial line load is shown for comparison only.',
  'Shell theory and the shell FE are cross-checks: neither changes the verdict.',
]);

/**
 * The report page for a bare pipe case. feResults: the shell FE's solved meshes when they were run on these inputs
 * (the screen passes them only then), otherwise null. Options: generatedAt, appVersion.
 */
export function buildBarePipeReportHtml(raw, { feResults = null, generatedAt = new Date(), appVersion = '' } = {}) {
  const c = normalizeBarePipeCase(raw);
  const result = runBarePipeCase(c);
  const h = result.hand;
  const groups = [
    { name: 'Pipe', fields: BARE_PIPE_FIELDS.pipe },
    { name: 'Pad', choices: [['The pipe has a pad at the bearing', c.pad.on ? 'yes' : 'no']], fields: c.pad.on ? BARE_PIPE_FIELDS.pad : [] },
    { name: 'Bearing', fields: BARE_PIPE_FIELDS.bearing },
    { name: 'Load and allowable', fields: [...BARE_PIPE_FIELDS.load, ...BARE_PIPE_FIELDS.design] },
  ];
  return screenReportHtml({
    screen: 'Bare pipe on a bearing',
    title: c.title,
    generatedAt,
    appVersion,
    verdict: { word: !h.ok ? 'NOT CALCULATED' : h.pass ? 'PASS' : 'FAIL', pass: h.ok ? h.pass : false, html: barePipeVerdictHtml(result) },
    inputs: inputsTableHtml(c, groups, result.sources, SOURCE_WORDS),
    hand: `<h2>Hand check (CRF workbook)</h2>\n${barePipeHandHtml(result)}\n<h2>Shell theory for the same bearing</h2>\n${barePipeShellHtml(result)}`,
    fe: { heading: 'Shell FE cross-check', html: feResults?.length ? barePipeFeHtml(c, feResults) : null },
    limits: [{ heading: 'Hand check', items: BARE_PIPE_HAND_LIMITS }, { heading: 'Shell theory', items: SHELL_THEORY_LIMITS }, { heading: 'Shell FE', items: BARE_PIPE_FE_LIMITS }],
    judgement: BARE_PIPE_JUDGEMENT,
  });
}
