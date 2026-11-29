/**
 * Roadmap stage B, step B1: one report for the whole vessel (src/app/wrc/vessel-report.js).
 *
 * Checks:
 *  1. The worked vessel: the shell, one summary row per attachment with the governing stress the calculator
 *     gives, the highest marked, the layout drawn as a picture (nothing to focus), and each attachment's full
 *     calculation numbered under it (4, 4.1, …) with the same governing line as its own report.
 *  2. N2 moved next to L1: the spacing warning in the list, amber in the table and on the layout.
 *  3. An attachment the calculator refuses: "not calculated" in its row and its reason; the verdict counts it.
 *  4. Allowables: the code check verdict names a failing attachment, or says every one passes.
 *  5. US units, loads in global axes (the CAESAR II check vessel), names escaped.
 *  6. The single-attachment report keeps its parts; the vessel report never changes the vessel.
 */
import assert from 'node:assert/strict';
import { attachmentSizeText, buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';
import { attachmentReportParts, buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { EXAMPLE_VESSELS, checkVessel, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { stressText, unitSystem } from '../src/app/wrc/wrc-units.js';

let passed = 0;
const ok = (fn, name) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const at = new Date('2026-11-29T00:00:00Z');
const worked = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const report = (v) => buildVesselReportHtml(v, { generatedAt: at });
const moved = (v, i, patch) => ({ ...v, attachments: v.attachments.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
const section = (html, n) => html.slice(html.indexOf(`data-attachment-section="${n}"`), html.indexOf('</section>', html.indexOf(`data-attachment-section="${n}"`)));
const summaryRow = (html, i) => html.match(new RegExp(`<tr data-row="${i}"[^>]*>.*?</tr>`, 'u'))?.[0] ?? '';

// 1. The worked vessel.
ok(() => {
  const html = report(worked);
  const check = checkVessel(worked);
  assert.match(html, /<h1>WRC 537 local stress, whole vessel: Vessel with two nozzles and a lug<\/h1>/u);
  assert.match(html, /<h2>1\. Shell<\/h2>/u);
  assert.match(html, /<td class="n">12\.000 \/ 744\.000 \/ 62\.000<\/td>/u, 'T, Rm and γ of the corroded shell');
  check.rows.forEach((row) => {
    const tr = summaryRow(html, row.index);
    assert.ok(tr.includes(`<td>${row.name}</td>`), row.name);
    assert.ok(tr.includes(stressText(row.governing.stressIntensity, 2, unitSystem(row.input))), `${row.name} governing SI`);
    assert.ok(tr.includes(attachmentSizeText(row.input)));
  });
  assert.match(summaryRow(html, check.governingIndex), /class="gov"/u, 'the highest is marked');
  assert.match(html, /Highest stress intensity: L1, 153\.38 MPa at Au \(Case 1\)\./u);
  assert.match(html, /All 3 attachments are calculated for every load case\./u);
  assert.match(html, /Spacing rule used by this app \(WRC 537 has none\): edge gap at least 2\.5·√\(Rm·T\) = 236 mm; a warning only\./u);
  // The layout is a picture: every attachment drawn, nothing focusable, no "arrow keys".
  const layout = html.slice(html.indexOf('<h2>3. Layout</h2>'), html.indexOf('data-attachment-section="4"'));
  assert.equal((layout.match(/data-move="/gu) ?? []).length, 3);
  assert.doesNotMatch(layout, /tabindex|arrow keys|is-active|unrolled-readout/iu);
  // Each attachment's own calculation, numbered under it, with the same governing line as its own report.
  assert.deepEqual([...html.matchAll(/<h2>(\d+)\. Attachment ([^:]+):/gu)].map((m) => `${m[1]} ${m[2]}`), ['4 N1', '5 N2', '6 L1']);
  check.rows.forEach((row, k) => {
    const own = attachmentReportParts(row.batch, { generatedAt: at }).body;
    const govLine = own.match(/<p><b>Governing: [^<]+<\/b>/u)[0];
    const s = section(html, 4 + k);
    assert.ok(s.includes(govLine), `${row.name}: ${govLine}`);
    assert.match(s, new RegExp(`<h3>${4 + k}\\.1 Geometry and design data</h3>`, 'u'));
    assert.doesNotMatch(s.slice(s.indexOf('</h2>')), /<h2>/u, 'its sections are one level down');
  });
  assert.equal((html.match(/<h2>Limitations<\/h2>/gu) ?? []).length, 1, 'limitations once, for all');
  assert.match(html, /Stresses in the lug, its welds or its pad are not calculated\./u, 'the lug\'s limitation is kept');
  assert.equal((html.match(/class="sign"/gu) ?? []).length, 1);
}, 'the worked vessel: shell, summary, layout and each attachment\'s full calculation');

// 2. Too close.
ok(() => {
  const html = report(moved(worked, 1, { attachmentStation: 2850, attachmentAngle: 170 }));
  assert.match(html, /<ul data-role="vessel-report-checks"><li class="warn">N2 and L1 are 10 mm apart edge to edge, under 2\.5·√\(Rm·T\) = 236 mm\.<\/li>/u);
  assert.match(html, /<li class="">N2 and L1: their estimated stress zones overlap \(hatched on the stress map\)\./u, 'stage B4: and their zones overlap');
  assert.match(summaryRow(html, 1), /<span class="warn">L1, 10 mm<\/span>/u);
  assert.match(html, /class="vunroll__att is-close" data-move="1" data-flag="close"/u);
  assert.match(section(html, 5), /N2 is 10 mm from the nearest attachment, L1: too close\./u, 'and in N2\'s own section');
}, 'attachments too close: listed, amber in the table and the layout');

// 3. Not calculated.
ok(() => {
  const html = report(moved(worked, 0, { attachmentOutsideDiameter: 1200 }));
  assert.match(summaryRow(html, 0), /<span class="fail">not calculated<\/span>/u);
  assert.match(html, /2 of 3 attachments are calculated for every load case; the others are listed below with the reason\./u);
  assert.match(html, /<li class="fail">N1 is not calculated: /u);
  assert.match(section(html, 4), /<b>Not calculated\.<\/b>/u);
}, 'an attachment the calculator refuses is said to be not calculated, with its reason');

// 4. Allowables.
ok(() => {
  const high = { ...worked, shell: { ...worked.shell, allowableS: 30 } };
  assert.match(report(high), /Code check: <b class="fail">FAIL<\/b> at [^.]*L1\./u, 'L1 at 153 MPa is over SPS = 3S = 90 MPa');
  const generous = { ...worked, shell: { ...worked.shell, allowableS: 400 } };
  assert.match(report(generous), /Code check: <b class="pass">every attachment passes<\/b>\./u);
  assert.match(report(worked), /No allowable stress entered: stresses only, no code check\./u);
}, 'allowables: the verdict names the failing attachment, or says all pass');

// 5. US units, global loads, escaping.
ok(() => {
  const us = normalizeVessel({ ...EXAMPLE_VESSELS.TWO_NOZZLES_LUG, shell: { ...EXAMPLE_VESSELS.TWO_NOZZLES_LUG.shell, units: 'US' } });
  const html = report(us);
  assert.match(html, /Units: in and psi/u);
  assert.match(html, /<th class="n">Along \(in\)<\/th>/u);
  assert.match(html, /<th class="n">Governing SI \(psi\)<\/th>/u);
  const caesar = report(normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL));
  assert.match(section(caesar, 4), /data-role="report-global"/u, 'the loads as entered in global axes');
  assert.match(section(caesar, 4), /<h4>Loads as entered, in global axes<\/h4>/u);
  const named = moved(worked, 2, { attachmentName: '<b>L1</b>' });
  const esc = report(named);
  assert.doesNotMatch(esc, /<b>L1<\/b>/u);
  assert.match(esc, /&lt;b&gt;L1&lt;\/b&gt;/u);
}, 'US units, loads in global axes and names escaped');

// 6. The single report and the vessel.
ok(() => {
  const single = buildWrcReportHtml(checkVessel(worked).rows[0].batch, { generatedAt: at });
  assert.match(single, /^<!doctype html>/u);
  assert.match(single, /<h1>WRC 537 local stress: /u);
  assert.match(single, /<h2>Limitations<\/h2>/u);
  assert.match(single, /Prepared by \/ date/u);
  const before = JSON.stringify(worked);
  report(worked);
  assert.equal(JSON.stringify(worked), before);
}, 'the single-attachment report keeps its parts; the vessel is not changed');

console.log(`wrc vessel report: ${passed} checks passed`);
