/**
 * Roadmap stage B, step B1: one report for the whole vessel (empirical track).
 *
 * The shell, a summary of every attachment (its governing result and load case, its nearest neighbour), the
 * checks on the layout, the unrolled layout, and then each attachment's full WRC 537 report, as the
 * single-attachment report gives it. Each attachment is still checked on its own: WRC 537 does not cover two
 * attachments close together, so nothing is combined. The report reads the vessel and never changes it.
 */
import { WRC_BENDING_CLASS, WRC_SHELL_TYPES, deriveWrcGeometry, fmt, isHeadShell, isRectangular, isSphereShell, isTrunnion } from './wrc-calc.js';
import { WRC_MAXIMUM_CURVES_TEXT, maximumCurvesMode } from './wrc-maximum-curves.js';
import { WRC_LOAD_DIRECTIONS_FE_TEXT, WRC_LOAD_DIRECTIONS_TEXT, loadDirectionsMode } from './wrc-directions.js';
import { checkVessel } from './vessel-model.js';
import { gapLabel, ruleText, spacingSentence, vesselChecks, vesselMessages } from './vessel-checks.js';
import { buildUnrolledHtml, unrolledLayout } from './vessel-unrolled.js';
import { usesGlobal } from './vessel-axes.js';
import { overlapMessages, stressMap, stressMapNote } from './vessel-stressmap.js';
import { REPORT_STYLE, SIGN_HTML, attachmentReportParts, generatedLine, limitationsHtml, reportDocument, shearRow } from './wrc-report.js';
import { lengthText, roundSig, stressText, unitSystem } from './wrc-units.js';
import { vesselFeChapterHtml } from './vessel-fe-report.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

/** The unrolled layout in black on white: the app's own colours come from its theme, which a report has not got. */
const UNROLLED_PRINT_STYLE = `
  .layout{margin:8px 0;break-inside:avoid} .vunroll__svg{display:block;max-width:100%;height:auto;font-family:inherit}
  .vunroll__surface{fill:#e8edf5} .vunroll__grid{stroke:#999;stroke-opacity:.35;stroke-width:1} .vunroll__grid--major{stroke-opacity:.8}
  .vunroll__end{stroke:#222;stroke-width:2.2} .vunroll__end--open{stroke-width:1.2;stroke-dasharray:3 3}
  .vunroll__tick{font-size:10px;fill:#444} .vunroll__guide,.vunroll__hit,.vunroll__ring{display:none}
  .vunroll__foot{fill:#2f5fb3;fill-opacity:.25;stroke:#2f5fb3;stroke-width:1.2} .vunroll__foot--solid{fill-opacity:.5}
  .vunroll__foot--unplaced{stroke-dasharray:4 3} .vunroll__pad{fill:#b07d10;fill-opacity:.25;stroke:#b07d10;stroke-width:1}
  .vunroll__att.is-close .vunroll__foot,.vunroll__att.is-close .vunroll__pad{stroke:#b06a00;stroke-width:2.4}
  .vunroll__att.is-bad .vunroll__foot,.vunroll__att.is-bad .vunroll__pad{stroke:#b3261e;stroke-width:2.4}
  .vunroll__name{font-size:11px;fill:#111;font-weight:600} .vunroll__att.is-close .vunroll__name{fill:#b06a00} .vunroll__att.is-bad .vunroll__name{fill:#b3261e}
  .vunroll__att.is-fe .vunroll__foot,.vunroll__att.is-fe .vunroll__pad{stroke:#2f5fb3;stroke-width:2.4;stroke-dasharray:5 3} .vunroll__att.is-fe .vunroll__name{fill:#2f5fb3}
  .vunroll__caption{color:#555;margin-top:4px} .warn{color:#b06a00;font-weight:600} .fe{color:#2f5fb3;font-weight:600} td small{color:#555}
  .vmap__b1{fill:#b7d3f6;background:#b7d3f6} .vmap__b2{fill:#86b6ef;background:#86b6ef} .vmap__b3{fill:#5598e7;background:#5598e7}
  .vmap__b4{fill:#2a78d6;background:#2a78d6} .vmap__b5{fill:#1c5cab;background:#1c5cab} .vmap__b6{fill:#104281;background:#104281} .vmap__b7{fill:#0d366b;background:#0d366b}
  .vmap__b0{background:#fff;border:1px solid #999} .vmap__legend{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;margin-top:6px;color:#444}
  .vmap__legend b{flex-basis:100%;color:#111} .vmap__key{display:inline-flex;align-items:center;gap:4px} .vmap__sw{display:inline-block;width:12px;height:12px;border-radius:2px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .vunroll__svg--map .vunroll__surface{fill:#fff} .vunroll__svg--map .vunroll__foot{fill:#fff;fill-opacity:1;stroke:#222} .vunroll__svg--map .vunroll__grid{stroke-opacity:.2}
  .vmap__hatch{stroke:#111;stroke-width:1.2} .vmap__swhatch{background:repeating-linear-gradient(45deg,#111 0 1.5px,transparent 1.5px 4px);border:1px solid #999}
  .vunroll__svg--map .vunroll__name{paint-order:stroke;stroke:#fff;stroke-width:3px} .vmap rect{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .att,.fe-chapter{break-before:page} @media screen{.att,.fe-chapter{border-top:3px double #999;margin-top:28px}}
  .vmap__bover{fill:#f0b429;background:#f0b429} .cover-note{border:1px solid #bbb;padding:.6em .8em;margin:1em 0}
`;

const SHORT_LOCATION = Object.freeze({ ATTACHMENT: '', JUNCTION: 'shell + pad', PAD_EDGE: 'pad edge' });

function nameOf(c, i) { return String(c.attachmentName ?? '').trim() || `Attachment ${i + 1}`; }
function nounOf(c) { return isTrunnion(c) ? 'trunnion' : isRectangular(c) ? 'lug' : 'nozzle'; }

/** "nozzle Ø219.1 mm", "lug 200 × 100 mm": as typed, 6 significant figures in SI and 4 in US. */
export function attachmentSizeText(c) {
  const u = unitSystem(c);
  const len = (mm) => (mm === '' || !Number.isFinite(Number(mm)) ? '?' : `${Number(roundSig(Number(mm) / u.mmPer, u.id === 'SI' ? 6 : 4))}`);
  if (isRectangular(c)) return `${nounOf(c)} ${len(c.attachmentLength)} × ${len(c.attachmentWidth)} ${u.length}`;
  return `${nounOf(c)} Ø${len(c.attachmentOutsideDiameter)} ${u.length}`;
}

/** Each attachment's section: its own report's sections, numbered under the attachment and one level down. */
function attachmentSection(number, title, body) {
  const renumbered = body.replace(/<h2>(\d+)\. /gu, `<h2>${number}.$1 `);
  const demoted = renumbered.replace(/<(\/?)h([2-4])(?=[\s>])/gu, (_, slash, level) => `<${slash}h${Number(level) + 1}`);
  return `<section class="att" data-attachment-section="${number}">
<h2>${number}. ${title}</h2>
${demoted}
</section>`;
}

/**
 * The whole vessel's report as a page. `fe` (optional): a shell-FE cross-check run on the current inputs of
 * attachment `fe.index` ({ index, caseName, reference, result }); it is shown in that attachment's section.
 * `feResults` (optional, Phase 7.3): the FE results kept by the panel (Map: run key → result); the runs solved on
 * the current inputs go in a chapter of their own after the attachments, apart from every WRC 537 number.
 */
export function buildVesselReportHtml(vessel, options = {}) {
  const { title, content, style } = vesselReportContent(vessel, options);
  return reportDocument(title, content, style);
}

/** The vessel report's page title, body HTML and style, for embedding (Phase 6: the project report). */
export function vesselReportContent(vessel, { generatedAt = new Date(), appVersion = '', fe = null, feResults = null, feCategories } = {}) {
  const check = checkVessel(vessel);
  const cases = check.rows.map((r) => r.input);
  const checks = vesselChecks(cases, check.rows.map((r) => r.batch));
  const first = cases[0];
  const u = unitSystem(first);
  const L = (mm, digits) => lengthText(mm, digits, u);
  const S = (mpa, digits) => stressText(mpa, digits, u);
  const g = deriveWrcGeometry(first);
  const n = cases.length;
  const allowable = Number(first.allowableS) > 0;
  const title = first.title || 'Vessel';
  const sphere = isSphereShell(first); // Step E1: a sphere or head has no layout drawing or stress map.

  // 1. The shell.
  const shell = `<h2>1. Shell</h2>
<table>
<tr><th>Item</th><th>Symbol</th><th class="n">Value</th><th>Unit</th></tr>
${sphere ? `<tr><td>Shell</td><td>—</td><td class="n">${esc(WRC_SHELL_TYPES[first.shellType])}</td><td>—</td></tr>
<tr><td>${isHeadShell(first) ? 'Inside radius of curvature at the attachments' : 'Outside diameter'} / nominal thickness / corrosion allowance</td><td>${isHeadShell(first) ? 'R<sub>i</sub>' : 'D<sub>o</sub>'} / t<sub>n</sub> / CA</td><td class="n">${isHeadShell(first) ? L(Number(first.headInsideRadius), 2) : L(g.OD, 2)} / ${L(g.tn, 2)} / ${L(g.ca, 2)}</td><td>${u.length}</td></tr>
<tr><td>Corroded thickness / mean radius</td><td>T / R<sub>m</sub></td><td class="n">${L(g.T, 3)} / ${L(g.Rm, 3)}</td><td>${u.length}</td></tr>`
    : `<tr><td>Outside diameter / nominal thickness / corrosion allowance</td><td>D<sub>o</sub> / t<sub>n</sub> / CA</td><td class="n">${L(g.OD, 2)} / ${L(g.tn, 2)} / ${L(g.ca, 2)}</td><td>${u.length}</td></tr>
<tr><td>Corroded thickness / mean radius / γ = R<sub>m</sub>/T</td><td>T / R<sub>m</sub> / γ</td><td class="n">${L(g.T, 3)} / ${L(g.Rm, 3)} / ${fmt(g.gamma, 3)}</td><td>${u.length} / ${u.length} / —</td></tr>
<tr><td>Cylinder length between heads or stiffeners</td><td>L</td><td class="n">${Number(first.cylinderLength) > 0 ? L(Number(first.cylinderLength), 0) : 'not given'}</td><td>${u.length}</td></tr>`}
<tr><td>Design pressure (internal +)</td><td>p</td><td class="n">${S(Number(first.designPressure) || 0, 3)}</td><td>${u.stress}</td></tr>
${first.pressureStressMethod === 'LAME' ? '<tr><td colspan="4">Pressure stress: thick wall (Lamé), at each surface. The radial stress (−p at the inside surface) is not added; PL and Pm use the thin-shell membrane stress.</td></tr>\n' : ''}${loadDirectionsMode(first) === 'WORST' ? `<tr><td colspan="4">${esc(`${WRC_LOAD_DIRECTIONS_TEXT} ${WRC_LOAD_DIRECTIONS_FE_TEXT}`)}</td></tr>\n` : ''}${sphere && maximumCurvesMode(first) === 'MAXIMUM' ? `<tr><td colspan="4">${esc(WRC_MAXIMUM_CURVES_TEXT)}</td></tr>\n` : ''}${allowable ? `<tr><td>Allowable stress / secondary limit</td><td>S / S<sub>PS</sub></td><td class="n">${S(Number(first.allowableS), 2)} / ${Number(first.allowableSps) > 0 ? S(Number(first.allowableSps), 2) : `${S(3 * Number(first.allowableS), 2)} (3S)`}</td><td>${u.stress}</td></tr>
<tr><td colspan="4">Load bending stress classified as: ${esc(WRC_BENDING_CLASS[first.bendingClass] ?? WRC_BENDING_CLASS.Q)}</td></tr>${shearRow(first)}` : '<tr><td colspan="4">No allowable stress entered: stresses only, no code check.</td></tr>'}
</table>`;

  // 2. Every attachment's governing result.
  const rows = check.rows.map((row) => {
    const c = row.input;
    const gov = row.governing;
    const cc = row.batch.codeCheck;
    const near = checks.nearest[row.index];
    let nearText = '—';
    if (near) {
      const other = esc(nameOf(cases[near.other], near.other));
      nearText = near.overlap ? `<span class="fail">overlaps ${other}</span>`
        : near.gap < checks.rule.limit ? `<span class="warn">${other}, ${gapLabel(near.gap, u)}</span>` : `${other}, ${gapLabel(near.gap, u)}`;
    }
    const station = c.attachmentStation === '' || c.attachmentStation === null || c.attachmentStation === undefined ? '—' : L(Number(c.attachmentStation), 0);
    const where = gov?.locationId && gov.locationId !== 'ATTACHMENT' ? ` (${SHORT_LOCATION[gov.locationId]})` : '';
    const m = checks.methods[row.index];
    const method = `<td data-method="${m.kind}"><span class="${{ warn: 'warn', fe: 'fe', bad: 'fail' }[m.tone] ?? ''}">${esc(m.label)}</span><br><small>${esc(m.short)}</small></td>`;
    return `<tr data-row="${row.index}"${row.index === check.governingIndex ? ' class="gov"' : ''}><td>${esc(nameOf(c, row.index))}</td><td>${esc(attachmentSizeText(c))}</td>${method}<td class="n">${station}</td><td class="n">${fmt(Number(c.attachmentAngle) || 0, 0)}°</td><td>${nearText}</td>`
      + `<td class="n">${gov ? S(gov.stressIntensity, 2) : '<span class="fail">not calculated</span>'}</td><td>${gov ? `${gov.location}${where}` : '—'}</td><td>${gov ? esc(gov.name) : '—'}</td>`
      + `<td>${cc ? `<span class="${cc.pass ? 'pass' : 'fail'}">${cc.pass ? 'pass' : 'FAIL'}</span>` : '—'}</td></tr>`;
  }).join('\n');
  const govRow = check.governingIndex === null ? null : check.rows[check.governingIndex];
  const calculated = check.rows.filter((r) => r.batch.allCalculated).length;
  const failing = check.rows.filter((r) => r.batch.codeCheck && !r.batch.codeCheck.pass).map((r) => esc(nameOf(r.input, r.index)));
  // The layout and its estimated stress map (stage B3), whose overlapping zones (stage B4) join the checks.
  const plan = sphere ? null : unrolledLayout(cases);
  const map = sphere ? null : stressMap(cases, check.rows.map((r) => r.batch), plan);
  const messages = [...vesselMessages(cases, checks), ...(sphere ? [] : overlapMessages(cases, map))];
  const summary = `<h2>2. Summary of the attachments</h2>
<table data-role="vessel-summary">
<tr><th>Attachment</th><th>Type and size</th><th>Method</th><th class="n">Along (${u.length})</th><th class="n">Around</th><th>Nearest, edge gap</th><th class="n">Governing SI (${u.stress})</th><th>Point</th><th>Load case</th><th>Code check</th></tr>
${rows}
</table>
<p data-role="vessel-verdict"><b>${govRow ? `Highest stress intensity: ${esc(nameOf(govRow.input, govRow.index))}, ${S(govRow.governing.stressIntensity, 2)} ${u.stress} at ${govRow.governing.location} (${esc(govRow.governing.name)}).` : 'No attachment could be calculated.'}</b>
${calculated === n ? `All ${n} attachments are calculated for every load case.` : `${calculated} of ${n} attachments are calculated for every load case; the others are listed below with the reason.`}
${allowable ? (failing.length ? ` Code check: <b class="fail">FAIL</b> at ${failing.join(', ')}.` : ' Code check: <b class="pass">every attachment passes</b>.') : ''}</p>
<div class="muted">Each attachment is checked on its own, with its own load cases: WRC 537 does not cover two attachments close together, so no stresses are combined.${checks.rule ? ` Spacing rule used by this app (WRC 537 has none): ${esc(ruleText(checks.rule, u))}; a warning only.` : ''}</div>
${messages.length ? `<h3>Checks on the layout</h3>
<ul data-role="vessel-report-checks">${messages.map((m) => `<li class="${{ bad: 'fail', close: 'warn', fe: 'fe' }[m.level] ?? ''}">${esc(m.text)}</li>`).join('')}</ul>` : ''}
<div class="muted">Method: read from the calculator's own result for each attachment. ${sphere
    ? 'WRC 537 section 3 (spherical shells): rigid charts SR-2/SR-3 for solid attachments, square lugs and pad edges, nozzle charts SP/SM-1 to 10 for nozzles and pipe trunnions; not calculated otherwise, with the reason.'
    : 'WRC 537 round (Table 5) for nozzles and trunnions, WRC 537 rectangular (§4.2.2, Tables 6–8) for lugs; FE only where WRC 537 refuses a lug only for limits the shell FE model does not have (run it in the form); not calculated otherwise, with the reason.'}</div>`;

  // 3. The layout, with the estimated stress map (stage B3).
  const layout = sphere ? `<h2>3. Layout</h2>
<div class="muted" data-role="vessel-report-no-layout">No layout drawing: the unrolled layout, the spacing rule and the stress map are for cylinders. On a ${esc(String(WRC_SHELL_TYPES[first.shellType]).toLowerCase())} each attachment is checked on its own with WRC 537 section 3.</div>` : `<h2>3. Layout</h2>
<div class="layout">${buildUnrolledHtml(cases, -1, { layout: plan, flags: checks.flags, methods: checks.methods, interactive: false, map, mapNote: map ? stressMapNote(map, u) : '' })}</div>
<div class="muted">The shell unrolled: along runs left to right from the end the positions are measured from; around runs top to bottom from 0° at the top, clockwise looking from that end. Footprints and pads at true size.${map ? ' The blue shading is the estimated stress map described under the drawing: an estimate by this app, not a WRC 537 result.' : ''}${checks.flags.some(Boolean) ? ' Red: not calculated; blue dashed: FE only; amber: closer than the spacing rule to another attachment.' : ''}</div>`;

  // Phase 7.3: the FE for every attachment, in a chapter after the attachments and apart from them. It includes
  // the single cross-check's run, so that run is then not repeated in its attachment's section.
  const feChapter = feResults ? vesselFeChapterHtml(vessel, feResults, { number: String(4 + n), map, categories: feCategories }) : null;

  // 4…: each attachment's full report.
  const limitations = new Set();
  const sections = check.rows.map((row, k) => {
    const i = row.index;
    const c = row.input;
    const parts = attachmentReportParts(row.batch, {
      generatedAt, appVersion, inVessel: true,
      fe: !feChapter && fe && fe.index === i ? fe : null,
      vessel: {
        name: c.attachmentName, count: n, others: cases.filter((_, j) => j !== i), spacing: spacingSentence(cases, checks, i),
        global: usesGlobal(c) ? { axes: c.axes, angle: c.attachmentAngle, cases: c.loadCases } : null,
      },
    });
    parts.limitations.forEach((x) => limitations.add(x));
    return attachmentSection(4 + k, `Attachment ${esc(nameOf(c, i))}: ${esc(attachmentSizeText(c))}`, parts.body);
  }).join('\n');

  const all = [
    'Each attachment is checked on its own. WRC 537 does not cover two attachments close together, so their stresses are not combined; the spacing warning is this app\'s rule, not WRC 537\'s.',
    ...(map ? ['The stress map in the layout is this app\'s estimate between the eight WRC 537 points, not a WRC 537 result and not a shell maximum: the stresses to rely on are the eight points in each attachment\'s section.'] : []),
    ...limitations,
  ];
  const content = `<h1>WRC 537 local stress, whole vessel: ${esc(title)}</h1>
${generatedLine(generatedAt, appVersion)}
${u.id === 'SI' ? '' : `<div class="muted">Units: ${u.length} and ${u.stress}; loads in the units entered. Calculated in mm, N and MPa and converted for this report.</div>`}
<div class="tier"><b>Method:</b> WRC Bulletin 537 (2013), cylindrical shell. ${n} attachment${n > 1 ? 's' : ''} on one shell, each checked on its own with its own load cases. Sections 4 onwards give each attachment's full calculation.</div>
${shell}
${summary}
${layout}
${sections}
${feChapter ? `${feChapter}\n` : ''}${limitationsHtml(all)}
${SIGN_HTML}`;
  return { title: `WRC 537 vessel report: ${title}`, content, style: REPORT_STYLE + UNROLLED_PRINT_STYLE };
}
