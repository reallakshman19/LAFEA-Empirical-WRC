/**
 * The branch connection's results as HTML, for the screen and for its report (Appendix A step 2 of the 2026-12-20
 * handover). The screen (branch-panel.js) shows these same pieces, so the report's numbers are the screen's.
 *
 * The report: title, verdict, inputs with their sources, B31.3 304.3.3 reinforcement with every step, the i and k
 * factors, the shell FE when it was run on these inputs (otherwise a line saying it was not), the limits, and what is
 * judgement. The FE never changes a hand number: the hand part is the same with and without it. Pure: no DOM.
 */
import { BRANCH_FIELDS, SOURCE_WORDS, normalizeBranchCase, runBranchCase } from './branch-case.js';
import { BRANCH_HAND_LIMITS } from './branch-reinforcement.js';
import { BRANCH_SIF_LIMITS } from './branch-sif.js';
import { BRANCH_FE_LIMITS } from './branch-fe-spec.js';
import { esc, f1, f2, f3, inputsTableHtml, screenReportHtml } from '../report-parts/screen-report.js';

/** The verdict box: the reinforcement check alone. */
export function branchVerdictHtml(result) {
  const r = result.reinforcement;
  if (!r.ok) return `<div class="shoe__verdict shoe__verdict--bad" data-role="branch-verdict">Not calculated: ${r.reasons.map(esc).join(' ')}</div>`;
  const range = r.inRange ? '' : ` <strong>Outside B31.3 304.3.1:</strong> ${r.applicability.map(esc).join(' ')}`;
  return `<div class="shoe__verdict ${r.adequate ? 'shoe__verdict--ok' : 'shoe__verdict--bad'}" data-role="branch-verdict"><strong>${r.adequate ? 'Adequate' : 'Not adequate'}</strong> for internal pressure: reinforcement available ${f1(r.available)} mm² against ${f1(r.required)} mm² required (ratio ${f3(r.ratio)}).${range}</div>`;
}

/** Every step of B31.3 304.3.3. Empty when not calculated. */
export function branchHandHtml(result) {
  const r = result.reinforcement;
  if (!r.ok) return '';
  const a = r.areas;
  return `
        <table class="wrc__table" data-role="branch-steps"><thead><tr><th>Step</th><th>Value</th><th>How</th></tr></thead><tbody>
        <tr><td>th, run pressure thickness</td><td>${f3(r.th)} mm</td><td>P·Dh / 2(Sh·Eh·Wh + P·Yh)</td></tr>
        <tr><td>tb, branch pressure thickness</td><td>${f3(r.tb)} mm</td><td>P·Db / 2(Sb·Eb·Wb + P·Yb)</td></tr>
        <tr><td>Th, Tb, Tr, minimum walls</td><td>${f3(r.Th)}, ${f3(r.Tb)}, ${f3(r.Tr)} mm</td><td>nominal × (1 − mill tolerance); the pad with the run's</td></tr>
        <tr><td>L4, zone height</td><td>${f3(r.L4)} mm</td><td>min(2.5(Th − c), 2.5(Tb − c) + Tr)</td></tr>
        <tr><td>d1, hole length in the run</td><td>${f2(r.d1)} mm</td><td>(Db − 2(Tb − c)) / sin β</td></tr>
        <tr><td>d2, zone half-width</td><td>${f2(r.d2)} mm</td><td>max(d1, (Tb − c) + (Th − c) + d1/2), at most Dh</td></tr>
        <tr><td>A1, required</td><td>${f2(a.A1)} mm²</td><td>th·d1·(2 − sin β)</td></tr>
        <tr><td>A2, run's spare wall</td><td>${f2(a.A2)} mm²</td><td>(2d2 − d1)(Th − th − c)</td></tr>
        <tr><td>A3, branch's spare wall</td><td>${f2(a.A3)} mm²</td><td>2·L4·(Tb − tb − c) / sin β${a.A3 < a.A3full ? ', × Sb/Sh' : ''}</td></tr>
        <tr><td>A4, pad and welds</td><td>${f2(a.A4)} mm²</td><td>pad ${f2(a.padArea)} + branch fillet ${f2(a.branchWeld)} + pad fillet ${f2(a.padWeld)} (throats ${f2(r.tc)} and ${f2(r.tr)} mm)</td></tr>
        <tr><td>A2 + A3 + A4, available</td><td>${f2(r.available)} mm²</td><td>adequate when at least A1</td></tr>
        </tbody></table>
        ${r.notes.map((n) => `<p class="wrc__help"><strong>Note:</strong> ${esc(n)}</p>`).join('')}`;
}

/** The i and k factors by B31.3 Table D300 and EPRI TR-110996. */
export function branchSifHtml(result) {
  const { d300, epri } = result;
  return d300 && epri ? `
      <table class="wrc__table" data-role="branch-sif"><thead><tr><th>Source</th><th>i in-plane</th><th>i out-of-plane</th><th>i torsion</th><th>k in-plane</th><th>k out-of-plane</th><th>k torsion</th></tr></thead><tbody>
      <tr><td>B31.3 Table D300, fabricated tee (${esc(d300.form)}, h ${f3(d300.h)})</td><td>${f2(d300.inPlane)}</td><td>${f2(d300.outOfPlane)}</td><td>—</td><td>1</td><td>1</td><td>1</td></tr>
      <tr><td>EPRI TR-110996, branch end${result.case.pad.on ? ' (for an unreinforced branch: the pad is not in it)' : ''}</td><td>${f2(epri.i.branch.inPlane)}</td><td>${f2(epri.i.branch.outOfPlane)}</td><td>${f2(epri.i.branch.torsion)}</td><td>${f2(epri.k.inPlane)}</td><td>${f2(epri.k.outOfPlane)}</td><td>${f2(epri.k.torsion)}</td></tr>
      <tr><td>EPRI TR-110996, run ends</td><td>${f2(epri.i.run.inPlane)}</td><td>${f2(epri.i.run.outOfPlane)}</td><td>${f2(epri.i.run.torsion)}</td><td colspan="3">small below d/D 0.5</td></tr>
      </tbody></table>
      <p class="wrc__help">k is the number of branch outside diameters of extra branch length that gives the junction's own rotation, at the run's outside surface. R/T ${f1(epri.ratios.RT)}, r/t ${f1(epri.ratios.rt)}, r/R ${f2(epri.ratios.rR)}, t/T ${f2(epri.ratios.tT)} (mean radii, walls less corrosion).${epri.inRange ? '' : ` <strong>Outside the EPRI equations' FE range:</strong> ${epri.outside.map(esc).join('; ')}.`}</p>` : '<p class="wrc__help">Enter both pipes\' diameters and walls.</p>';
}

/** The shell FE's k and C for the case `c` it was run on, beside the EPRI equations. */
export function branchFeHtml(c, results) {
  const last = results.at(-1);
  const prev = results.length > 1 ? results.at(-2) : null;
  const epri = runBranchCase(c).epri;
  const keys = [['inPlane', 'In-plane'], ['outOfPlane', 'Out-of-plane'], ['torsion', 'Torsion']];
  const change = (a, b) => (b && Number.isFinite(a) && Math.abs(b) > 1e-9 ? `${((a / b - 1) * 100).toFixed(1)} %` : '—');
  return `<p class="wrc__help" data-role="branch-fe-mesh">Mesh: ${results.map((r) => `${r.mesh.unknowns.toLocaleString('en')} unknowns`).join(', then ')}. Run ${f1(last.geometry.L)} mm long, branch ${f1(last.geometry.H)} mm from the run's surface to its end.</p>
      <table class="wrc__table" data-role="branch-fe-table"><thead><tr><th>Moment on the branch</th><th>k, shell FE</th><th>k, EPRI eq.</th><th>C, shell FE</th><th>i ≈ C/2</th><th>i, EPRI eq.</th><th>Peak at</th>${prev ? '<th>Change of k, C with the mesh</th>' : ''}</tr></thead><tbody>
      ${keys.map(([k, label]) => `<tr><td>${label}</td><td>${f2(last.branch.k[k])}</td><td>${f2(epri?.k[k])}</td><td>${f2(last.branch.C[k])}</td><td>${f2(last.branch.i[k])}</td><td>${f2(epri?.i.branch[k])}</td><td>${esc(last.branch.where[k].side)} side, ${esc(last.branch.where[k].surface)}</td>${prev ? `<td>${change(last.branch.k[k], prev.branch.k[k])}, ${change(last.branch.C[k], prev.branch.C[k])}</td>` : ''}</tr>`).join('')}
      </tbody></table>
      <p class="wrc__help">Nominal walls less corrosion; the branch at 90 degrees. Against EPRI TR-110996's own 26 FE models (r/R up to 0.9) this model's k is within 15 % for most branches above d/D 0.4 and low for small branches; see the Status page's benchmarks and docs/BRANCH.md.</p>`;
}

export const BRANCH_JUDGEMENT = Object.freeze([
  'The verdict is B31.3 304.3.3 reinforcement for internal pressure alone. The i and k factors and the FE are shown beside it and decide nothing.',
  'Which i and k to use in the piping analysis (B31.3 Table D300, EPRI TR-110996, or the FE) is the engineer\'s choice.',
  'The shell FE is a cross-check. On EPRI TR-110996\'s own models it came out about 17 % stiffer in k, and more for small branches (docs/BRANCH.md).',
]);

/**
 * The report page for a branch case. feResults: the shell FE's solved meshes when they were run on these inputs
 * (the screen passes them only then), otherwise null. Options: generatedAt, appVersion.
 */
export function buildBranchReportHtml(raw, { feResults = null, generatedAt = new Date(), appVersion = '' } = {}) {
  const c = normalizeBranchCase(raw);
  const result = runBranchCase(c);
  const r = result.reinforcement;
  const groups = [
    { name: 'Design', fields: BRANCH_FIELDS.design },
    { name: 'Run pipe (header)', fields: BRANCH_FIELDS.run },
    { name: 'Branch pipe', fields: BRANCH_FIELDS.branch },
    { name: 'Reinforcing pad', choices: [['The branch has a reinforcing pad', c.pad.on ? 'yes' : 'no']], fields: c.pad.on ? BRANCH_FIELDS.pad : [] },
  ];
  return screenReportHtml({
    screen: 'Branch connection',
    title: c.title,
    generatedAt,
    appVersion,
    verdict: { word: !r.ok ? 'NOT CALCULATED' : r.adequate ? 'PASS' : 'FAIL', pass: r.ok ? r.adequate : false, html: branchVerdictHtml(result) },
    inputs: inputsTableHtml(c, groups, result.sources, SOURCE_WORDS),
    hand: `<h2>Reinforcement for internal pressure (B31.3 304.3.3)</h2>\n${branchHandHtml(result)}\n<h2>Stress intensification (i) and flexibility (k) factors</h2>\n${branchSifHtml(result)}`,
    fe: { heading: 'Shell FE cross-check', html: feResults?.length ? branchFeHtml(c, feResults) : null },
    limits: [{ heading: 'Reinforcement check', items: BRANCH_HAND_LIMITS }, { heading: 'The i and k factors', items: BRANCH_SIF_LIMITS }, { heading: 'Shell FE', items: BRANCH_FE_LIMITS }],
    judgement: BRANCH_JUDGEMENT,
  });
}
