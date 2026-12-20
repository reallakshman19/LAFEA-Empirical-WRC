/**
 * The vessel skirt's results as HTML, for the screen and for its report (Appendix A step 2 of the 2026-12-20
 * handover). The screen (skirt-panel.js) shows these same pieces, so the report's numbers are the screen's.
 *
 * The report: title, result, inputs with their sources, the workbook's chart and fin theory with the temperature
 * down the skirt, the shell estimate at the skirt's top, the axisymmetric FE when it was run on these inputs
 * (otherwise a line saying it was not), the limits, where the method comes from, and what is judgement. The FE never
 * changes a hand number: the hand part is the same with and without it (its temperature plot shows the FE only in the
 * FE section). Pure: no DOM.
 */
import { SKIRT_FIELDS, SOURCE_WORDS, normalizeSkirtCase, runSkirtCase, skirtFeComparison } from './skirt-case.js';
import { INSULATION_WORDS, SKIRT_HAND_LIMITS, finFraction } from './skirt-hand.js';
import { SKIRT_FE_LIMITS } from './skirt-fe.js';
import { esc, f1, f2, f3, f4, inputsTableHtml, pct, screenReportHtml } from '../report-parts/screen-report.js';

export const SHELL_ESTIMATE_LIMITS = Object.freeze([
  'Thin-shell theory for a long cylinder (Timoshenko), the skirt\'s temperature from the fin profile, uniform through its wall.',
  'The vessel is rigid at the skirt\'s top: no rotation, and its radial growth at the top temperature. The real shell and head rotate and give way, so the FE is lower (about half on the example).',
]);

/** Where the method, K and the 3·S screen come from, as found (2026-12-20). docs/SKIRT.md section 7. */
export const SKIRT_BASIS = Object.freeze([
  'Skirt temperature: a skirt heated at its top and losing heat from its faces is a fin (any heat-transfer text; also the approach suggested on the Eng-Tips forum, thread 199156). The workbook\'s chart is the fin\'s average to RMS 0.0065.',
  'Published profiles: a 1963 paper, "Temperature Gradients in Skirt Supports of Hot Vessels" (ASME, Journal of Engineering for Industry 85(2), p. 219), treats bare, fireproofed and insulated skirts of three thicknesses; it is behind a paywall, so no comparison was made. Its three cases match the workbook\'s three K values, which suggests it as the chart\'s origin; that is not confirmed.',
  'K = 1, 1.7, 2.7: no source found. One online calculator uses the same three insulation choices and K·h/√t, with no source; an online article gives K 1.0 (fire brick) and 1.6 (bare) with a different formula whose units are not stated. In fin terms K stands for √(h_c/k): with steel at about 45 W/m·K, K = 1, 1.7 and 2.7 mean a film of about 2.4, 7 and 18 W/m²·K over both faces, plausible for insulated, fireproofed and bare (an inference, not a source).',
  'The 3·S screen: thermal stress is secondary, never primary (ASME, Criteria of the Code for Design by Analysis in Sections III and VIII Division 2, 1969); primary plus secondary stress is held to 3·S so the junction shakes down (the same document; Moss, Pressure Vessel Design Manual, Table 1-1, 3·S below 2·Fy). ASME VIII-2 Part 5 uses S_PS, the larger of 3·S and 2·Sy, with conditions; that text was not re-read here. Add the primary stresses at the same place for a real check.',
]);

/** The temperature down the skirt: fin theory, the workbook's average, and the FE when it has run. SVG. */
export function profileSvg(hand, fe) {
  const W = 420; const H = 220; const L = 48; const R = 12; const T = 12; const B = 34;
  const h = hand.case.skirt.height;
  const Ta = hand.case.design.ambientC;
  const T0 = hand.case.design.topC;
  const x = (d) => L + ((W - L - R) * d) / h;
  const y = (t) => T + ((H - T - B) * (T0 - t)) / (T0 - Ta);
  const fin = Array.from({ length: 51 }, (_, i) => { const d = (h * i) / 50; return `${x(d).toFixed(1)},${y(Ta + finFraction(hand.fin.m, h, d) * (T0 - Ta)).toFixed(1)}`; }).join(' ');
  const feLine = fe ? fe.profile.filter((_, i) => i % 4 === 0).map((p) => `${x(p.x).toFixed(1)},${y(p.tempC).toFixed(1)}`).join(' ') : '';
  const wbY = y(hand.workbook.meanC);
  return `<svg class="skirt__profile" data-role="skirt-profile" viewBox="0 0 ${W} ${H}" role="img" aria-label="Temperature down the skirt" width="100%" style="max-width:${W}px">
    <rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="none" stroke="currentColor" stroke-opacity="0.3"/>
    <text x="${L - 6}" y="${T + 4}" text-anchor="end" font-size="10" fill="currentColor">${f1(T0)}</text>
    <text x="${L - 6}" y="${H - B}" text-anchor="end" font-size="10" fill="currentColor">${f1(Ta)}</text>
    <text x="${L}" y="${H - B + 14}" font-size="10" fill="currentColor">top</text>
    <text x="${W - R}" y="${H - B + 14}" text-anchor="end" font-size="10" fill="currentColor">base, ${f1(h)} mm</text>
    <text x="${(W + L) / 2}" y="${H - 6}" text-anchor="middle" font-size="10" fill="currentColor">depth below the skirt's top · °C</text>
    <line x1="${L}" x2="${W - R}" y1="${wbY.toFixed(1)}" y2="${wbY.toFixed(1)}" stroke="#b26b00" stroke-dasharray="5 3"/>
    <polyline points="${fin}" fill="none" stroke="#2563eb" stroke-width="2"/>
    ${feLine ? `<polyline points="${feLine}" fill="none" stroke="#c2410c" stroke-width="1.5" stroke-dasharray="2 2"/>` : ''}
    </svg>
    <p class="wrc__help">Blue: fin theory. Dashed orange line: the workbook's average T' (${f1(hand.workbook.meanC)} °C).${fe ? ' Red dots: the FE at mid-wall.' : ''}</p>`;
}

/** The junction region coloured by temperature (FE). SVG. */
function junctionSvg(fe) {
  const d = fe.drawing;
  const g = fe.geometry;
  const span = Math.max(8 * Math.max(g.Rso - g.Ri, g.w), 120);
  const r0 = g.Ri - span * 0.4; const r1 = g.Rso + span * 0.25; const z0 = -g.w - span * 0.9; const z1 = span * 0.5;
  const W = 300; const H = (W * (z1 - z0)) / (r1 - r0);
  const px = (r) => ((r - r0) / (r1 - r0)) * W;
  const py = (z) => ((z1 - z) / (z1 - z0)) * H;
  const tMin = Math.min(...d.T); const tMax = Math.max(...d.T);
  const colour = (t) => { const s = (t - tMin) / Math.max(tMax - tMin, 1e-9); return `hsl(${(240 - 240 * s).toFixed(0)} 80% 50%)`; };
  const polys = d.elements.map((ids) => {
    const xs = ids.map((i) => d.r[i]); const zs = ids.map((i) => d.z[i]);
    if (Math.max(...xs) < r0 || Math.min(...xs) > r1 || Math.max(...zs) < z0 || Math.min(...zs) > z1) return '';
    const t = ids.reduce((a, i) => a + d.T[i], 0) / 4;
    return `<polygon points="${ids.map((i) => `${px(d.r[i]).toFixed(1)},${py(d.z[i]).toFixed(1)}`).join(' ')}" fill="${colour(t)}" stroke="#0003" stroke-width="0.3"/>`;
  }).join('');
  return `<svg data-role="skirt-junction" viewBox="0 0 ${W} ${H.toFixed(0)}" width="100%" style="max-width:${W}px" role="img" aria-label="Temperature at the junction, FE"><defs><clipPath id="skirt-clip"><rect width="${W}" height="${H.toFixed(0)}"/></clipPath></defs><g clip-path="url(#skirt-clip)">${polys}</g></svg>
    <p class="wrc__help">The junction in section (vessel axis to the left), coloured from ${f1(tMin)} °C (blue) to ${f1(tMax)} °C (red). Shell above, 2:1 head curving away to the left, skirt below.</p>`;
}

/** The result box: the skirt's average temperature and growth, and the shell estimate at its top. */
export function skirtVerdictHtml(result) {
  if (!result.ok) return `<div class="shoe__verdict shoe__verdict--bad" data-role="skirt-verdict">Not calculated: ${result.reasons.map(esc).join(' ')}</div>`;
  const { workbook: w, fin, shell } = result;
  return `<div class="shoe__verdict shoe__verdict--ok" data-role="skirt-verdict">The skirt's average temperature is <strong>${f1(w.meanC)} °C</strong> by the workbook (fin theory ${f1(fin.meanC)} °C), so it grows <strong>${f3(w.growthMm)} mm</strong> over its ${f1(result.case.skirt.height)} mm.${shell ? ` With a rigid vessel, shell theory puts the axial bending at its top at up to ${f1(shell.topBending)} MPa${shell.screen ? `, ${f2(shell.screen.ratio)} × 3·S (thermal range only)` : ''}.` : ''}${w.beyondChart ? ' K·h/√t is past the end of the workbook\'s chart, so F is held at its last value.' : ''}</div>`;
}

/** The workbook's chart and fin theory. Empty when not calculated. */
export function skirtHandHtml(result) {
  if (!result.ok) return '';
  const { workbook: w, fin } = result;
  return `
        <table class="wrc__table" data-role="skirt-hand-table"><thead><tr><th>Method</th><th>K·h/√t</th><th>F</th><th>Average T'</th><th>Growth</th></tr></thead><tbody>
        <tr><td>The workbook (its chart, F rounded to 3 decimals)</td><td>${f2(w.chartParameter)}</td><td>${f4(w.F)}</td><td>${f2(w.meanC)} °C</td><td>${f3(w.growthMm)} mm</td></tr>
        <tr><td>Fin theory: F = tanh(mh)/mh, mh = 0.444·K·h/√t</td><td>${f2(w.chartParameter)}</td><td>${f4(fin.F)}</td><td>${f2(fin.meanC)} °C</td><td>${f3(fin.growthMm)} mm</td></tr>
        </tbody></table>
        <p class="wrc__help">K·h/√t with h in ft and t in in, as the workbook's chart. T' = Ta + F·(T − Ta); growth = h·α·(T' − Ta). Fin: θ(x)/θ0 = cosh(m(h − x))/cosh(mh), m = ${f4(fin.m * 1000)} per metre; it is the chart to within 0.03 in F (RMS 0.0065). ΔT = ${f1(w.deltaF)} °F, ΔT' = ${f2(w.deltaPrimeF)} °F.</p>`;
}

/** The shell estimate at the skirt's top (rigid vessel), with the 3·S screen when S is given. Empty when not calculated. */
export function skirtShellHtml(result) {
  if (!result.ok) return '';
  const { shell } = result;
  return shell
        ? `<table class="wrc__table" data-role="skirt-shell-table"><thead><tr><th>At the skirt's top</th><th>MPa</th></tr></thead><tbody>
          <tr><td>Axial bending, outside surface (rigid vessel)</td><td>${f1(shell.topBending)}</td></tr>
          <tr><td>Hoop (Poisson part of the bending)</td><td>${f1(shell.topHoop)}</td></tr>
          ${shell.screen ? `<tr data-role="skirt-shell-screen"><td>Against 3·S = ${f1(shell.screen.limit)} (thermal range only)</td><td>${f2(shell.screen.ratio)} × 3·S: ${shell.screen.pass ? 'within' : 'over'}</td></tr>` : ''}</tbody></table>
          <p class="wrc__help">Mean radius ${f1(shell.radius)} mm; β = ${f4(shell.beta)} /mm, so the bending dies out within about ${f1(Math.PI / shell.beta)} mm.${shell.semiInfinite ? '' : ' The skirt is short (β·h below 3): the long-cylinder formula is rough.'}</p>`
        : `<p class="wrc__help" data-role="skirt-shell-refused">${result.shellReasons.map(esc).join(' ')}</p>`;
}

/** The FE's temperature and thermal stress for the case `state` it was run on, beside the hand numbers. */
export function skirtFeHtml(state, results) {
  const hand = runSkirtCase(state);
  if (!hand.ok) return '';
  const c = skirtFeComparison(results, hand);
  const many = results.length > 1;
  return `<p class="wrc__help" data-role="skirt-fe-mesh">Mesh: ${results.map((x) => `${x.elements.toLocaleString('en')} elements (${x.geometry.nT} through each wall)`).join(', then ')}. Heat balance ${c.last.heat.balance.toExponential(1)}. MPa, °C, mm.</p>
      <table class="wrc__table" data-role="skirt-fe-table"><thead><tr><th>Result</th><th>FE</th><th>Workbook</th><th>Fin theory</th>${many ? '<th>Change with the mesh</th>' : ''}</tr></thead><tbody>
      <tr><td>Skirt's top, mid-wall</td><td>${f1(c.skirtTopC)} °C</td><td>${f1(hand.case.design.topC)} °C (assumed)</td><td>${f1(hand.case.design.topC)} °C (assumed)</td>${many ? '<td>—</td>' : ''}</tr>
      <tr><td>F (average fraction of T − Ta)</td><td>${f4(c.F.fe)}</td><td>${f4(c.F.workbook)}</td><td>${f4(c.F.fin)}</td>${many ? '<td>—</td>' : ''}</tr>
      <tr><td>Average temperature T'</td><td>${f2(c.meanC.fe)} °C</td><td>${f2(c.meanC.workbook)} °C</td><td>${f2(c.meanC.fin)} °C</td>${many ? '<td>—</td>' : ''}</tr>
      <tr><td>Growth of the skirt</td><td>${f3(c.growth.fe)} mm</td><td>${f3(c.growth.workbook)} mm</td><td>${f3(c.growth.fin)} mm</td>${many ? '<td>—</td>' : ''}</tr>
      </tbody></table>
      <table class="wrc__table" data-role="skirt-fe-stress"><thead><tr><th>Thermal stress in the skirt</th><th>FE</th><th>Shell estimate (rigid vessel)</th>${many ? '<th>Change with the mesh</th>' : ''}</tr></thead><tbody>
      <tr><td>Axial bending, linearised across the wall at the skirt's top</td><td>${f1(c.top.axialBending)}</td><td>${f1(c.shellTopBending)}</td>${many ? `<td>${pct(c.top.change)}</td>` : ''}</tr>
      <tr><td>Membrane + bending stress intensity, half a wall below the top</td><td>${f1(c.half.mb)}</td><td>—</td>${many ? `<td>${pct(c.half.change)}</td>` : ''}</tr>
      <tr><td>Highest stress intensity in the skirt (at a sharp corner: grows with the mesh)</td><td>${f1(c.peak.skirt)}</td><td>—</td>${many ? `<td>${pct(c.peakChange)}</td>` : ''}</tr>
      ${c.screen ? `<tr data-role="skirt-fe-screen"><td>Thermal range screen: the larger of the two linearised intensities ÷ 3·S (${f1(c.screen.limit)})</td><td>${f2(c.screen.ratio)}: ${c.screen.pass ? 'within' : 'over'}</td><td>${hand.shell?.screen ? f2(hand.shell.screen.ratio) : '—'}</td>${many ? '<td>—</td>' : ''}</tr>` : ''}
      <tr><td>Highest in the shell, ring, head</td><td>${f1(c.peak.shell)}, ${f1(c.peak.ring)}, ${f1(c.peak.head)}</td><td>—</td>${many ? '<td>—</td>' : ''}</tr>
      </tbody></table>
      <p class="wrc__help">Thermal (secondary) stress only. The linearised numbers are the ones to compare with a range limit; the corner peak is not converged by nature. FE ÷ shell estimate at the top: ${f2(c.top.axialBending / c.shellTopBending)}.</p>
      ${junctionSvg(c.last)}`;
}

export const SKIRT_JUDGEMENT = Object.freeze([
  'The workbook\'s K values (1, 1.7 and 2.7) have no source found; what they mean as a film coefficient is an inference (see where the method comes from).',
  'The vessel\'s radius, walls and attachment depth, E and ν are example values or placeholders, not from the workbook or a code table, unless typed.',
  'The 3·S screen is of the thermal range only: the primary stresses at the same place are not added. Whether to keep 3·S or use S_PS (the larger of 3·S and 2·Sy) is open (docs/SKIRT.md section 8).',
  'The FE is a cross-check and never changes a hand number. Its corner peak grows with the mesh; the linearised stresses are the ones to compare with a limit.',
]);

/**
 * The report page for a skirt case. feResults: the FE's solved meshes when they were run on these inputs (the screen
 * passes them only then), otherwise null. Options: generatedAt, appVersion.
 */
export function buildSkirtReportHtml(raw, { feResults = null, generatedAt = new Date(), appVersion = '' } = {}) {
  const c = normalizeSkirtCase(raw);
  const result = runSkirtCase(c);
  const scr = result.ok ? result.shell?.screen : null;
  const insulation = INSULATION_WORDS[c.skirt.insulation] ?? 'K typed below';
  const groups = [
    { name: 'Temperatures', fields: SKIRT_FIELDS.design },
    { name: 'Skirt', choices: [['Insulation', insulation]], fields: SKIRT_FIELDS.skirt },
    { name: 'Material', fields: SKIRT_FIELDS.material },
    { name: 'Vessel and attachment (FE)', fields: SKIRT_FIELDS.vessel },
  ];
  const word = !result.ok ? 'NOT CALCULATED' : scr ? (scr.pass ? 'WITHIN 3·S' : 'OVER 3·S') : 'RESULT';
  const fe = feResults?.length && result.ok ? `${profileSvg(result, feResults.at(-1))}\n${skirtFeHtml(c, feResults)}` : null;
  return screenReportHtml({
    screen: 'Vessel skirt',
    title: c.title,
    generatedAt,
    appVersion,
    verdict: { word, pass: !result.ok ? false : scr ? scr.pass : null, html: skirtVerdictHtml(result) },
    inputs: inputsTableHtml(c, groups, result.sources, SOURCE_WORDS),
    hand: `<h2>Hand check (CRF workbook) and fin theory</h2>\n${skirtHandHtml(result)}\n${result.ok ? profileSvg(result, null) : ''}\n<h2>Shell theory at the skirt's top</h2>\n${skirtShellHtml(result)}`,
    fe: { heading: 'Axisymmetric FE: temperature and thermal stress', html: fe },
    limits: [
      { heading: 'Hand check', items: SKIRT_HAND_LIMITS },
      { heading: 'Shell estimate', items: SHELL_ESTIMATE_LIMITS },
      { heading: 'FE', items: SKIRT_FE_LIMITS },
      { heading: 'Where the method, K and the 3·S screen come from', items: SKIRT_BASIS },
    ],
    judgement: SKIRT_JUDGEMENT,
  });
}
