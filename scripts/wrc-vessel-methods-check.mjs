/**
 * Roadmap stage B, step B2: the method for each attachment, and why (src/app/wrc/vessel-methods.js).
 *
 * Checks:
 *  1. The worked vessel: two nozzles on WRC 537 round, the lug on WRC 537 rectangular, γ 62 interpolated.
 *  2. How γ was read follows the calculator's tier: the γ = 5 row, a tabulated row (γ = 50), interpolated.
 *  3. A pad is said to be checked at two locations; a trunnion is a round attachment of its diameter.
 *  4. A lug with torsion: FE only (the calculator's FE-only route), flagged 'fe', listed as FE only, not red;
 *     with one load case WRC 537 can do and one it cannot, both are said.
 *  5. A nozzle with β out of range: not calculated, with the calculator's own reason, flagged 'bad'.
 *  6. Every example: the method agrees with the calculator (WRC 537 when every case is calculated), and
 *     reading the method changes no result.
 *  7. The views: the unrolled view names the method; the vessel report has a Method column.
 */
import assert from 'node:assert/strict';
import { METHOD_LABEL, attachmentMethod } from '../src/app/wrc/vessel-methods.js';
import { vesselChecks, vesselMessages } from '../src/app/wrc/vessel-checks.js';
import { buildUnrolledHtml } from '../src/app/wrc/vessel-unrolled.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';
import { EXAMPLE_VESSELS, caseFor, checkVessel, normalizeCase, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { DEFAULT_CASE, EXAMPLE_CASES, calculateWrc537Cases } from '../src/app/wrc/wrc-calc.js';

let passed = 0;
const ok = (fn, name) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const worked = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const casesOf = (v) => v.attachments.map((_, i) => caseFor(v, i));
const moved = (v, i, patch) => ({ ...v, attachments: v.attachments.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
const methodOf = (c) => attachmentMethod(c, calculateWrc537Cases(c));
const TORSION = { name: 'Torsion', loads: { P: -5000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 300 } };

// 1. The worked vessel.
ok(() => {
  const m = vesselChecks(casesOf(worked)).methods;
  assert.deepEqual(m.map((x) => x.kind), ['WRC_ROUND', 'WRC_ROUND', 'WRC_RECT']);
  assert.deepEqual(m.map((x) => x.label), [METHOD_LABEL.WRC_ROUND, METHOD_LABEL.WRC_ROUND, METHOD_LABEL.WRC_RECT]);
  assert.equal(m[0].short, 'γ 62.0 (interpolated, judgement), β 0.129');
  assert.equal(m[2].short, 'γ 62.0 (interpolated, judgement), β1/β2 0.50');
  assert.deepEqual(m.map((x) => x.tone), ['warn', 'warn', 'warn'], 'interpolated γ is amber');
  assert.match(m[2].reason, /^Lug: WRC 537 §4\.2\.2: each term with its own β \(equations 28–30, Tables 6–8\)/u);
}, 'the worked vessel: WRC 537 round for the nozzles, rectangular for the lug');

// 2. γ as the calculator read it.
ok(() => {
  const g5 = methodOf(normalizeCase(EXAMPLE_CASES.GAMMA5_ORACLE));
  assert.equal(g5.short, 'γ 5.0 (source-qualified row), β 0.155');
  assert.equal(g5.tone, 'ok');
  // OD 1212, t 12: Rm = 600, γ = 50, a tabulated row.
  const g50 = methodOf(normalizeCase({ ...DEFAULT_CASE, shellOutsideDiameter: 1212, shellThickness: 12, corrosionAllowance: 0 }));
  assert.match(g50.short, /^γ 50\.0 \(tabulated row\)/u);
  assert.equal(g50.tone, 'ok');
  assert.match(methodOf(normalizeCase(EXAMPLE_CASES.CAESAR_GAMMA48)).short, /^γ 48\.0 \(interpolated, judgement\)/u);
}, 'γ is said as the calculator read it: γ = 5 row, tabulated row, interpolated');

// 3. Pad and trunnion.
ok(() => {
  const pad = methodOf(normalizeCase(EXAMPLE_CASES.PAD_36IN));
  assert.match(pad.short, /pad: 2 locations$/u);
  assert.match(pad.reason, /Checked at the attachment \(shell \+ pad\) and at the pad edge, as WRC 537 has no pad rule\./u);
  const tr = methodOf(normalizeCase(EXAMPLE_CASES.TRUNNION_10IN));
  assert.equal(tr.kind, 'WRC_ROUND');
  assert.match(tr.reason, /^Trunnion: WRC 537 Table 5 curves, as a round attachment of the trunnion's outside diameter\./u);
}, 'a pad is checked at two locations; a trunnion as a round attachment');

// 4. FE only.
ok(() => {
  const v = moved(worked, 2, { loadCases: [TORSION] });
  const c = vesselChecks(casesOf(v));
  assert.equal(c.methods[2].kind, 'FE_ONLY');
  assert.equal(c.methods[2].label, 'FE only');
  assert.equal(c.methods[2].short, 'torsion Mt');
  assert.equal(c.flags[2], 'fe');
  const msg = vesselMessages(casesOf(v), c).find((x) => x.attachments.includes(2));
  assert.deepEqual(msg, { level: 'fe', attachments: [2], text: 'L1: WRC 537 has no result (torsion Mt); FE only.' });
  const mixed = moved(worked, 2, { loadCases: [worked.attachments[2].loadCases[0], TORSION] });
  const mm = vesselChecks(casesOf(mixed)).methods[2];
  assert.equal(mm.label, 'WRC 537 rectangular / FE only');
  assert.match(mm.reason, /^WRC 537 has no result for 1 of 2 load cases \(torsion Mt\)/u);
}, 'a lug with torsion is FE only, not red; mixed load cases say both');

// 5. Not calculated.
ok(() => {
  const v = moved(worked, 0, { attachmentOutsideDiameter: 900 });
  const c = vesselChecks(casesOf(v));
  const own = checkVessel(v).rows[0].batch.cases[0].result.reasons[0].text;
  assert.equal(c.methods[0].kind, 'NOT_CALCULATED');
  assert.equal(c.methods[0].tone, 'bad');
  assert.equal(c.methods[0].short, own, 'the calculator\'s own reason');
  assert.equal(c.methods[0].reason, `This nozzle is not calculated: ${own}`);
  assert.equal(c.flags[0], 'bad');
}, 'a nozzle WRC 537 cannot take: not calculated, with the calculator\'s reason');

// 6. Agrees with the calculator, changes nothing.
ok(() => {
  for (const [key, ex] of Object.entries({ DEFAULT: DEFAULT_CASE, ...EXAMPLE_CASES })) {
    const c = normalizeCase(ex);
    const batch = calculateWrc537Cases(c);
    const before = JSON.stringify(batch.cases.map((x) => x.result.governing));
    const m = attachmentMethod(c, batch);
    assert.equal(m.kind.startsWith('WRC_'), batch.allCalculated, key);
    assert.equal(m.kind === 'WRC_RECT', c.attachmentType === 'RECTANGULAR' && batch.allCalculated, key);
    assert.equal(JSON.stringify(batch.cases.map((x) => x.result.governing)), before, `${key}: unchanged`);
  }
}, 'every example: the method agrees with the calculator, and no result changes');

// 7. The views.
ok(() => {
  const cases = casesOf(worked);
  const c = vesselChecks(cases);
  const html = buildUnrolledHtml(cases, 0, { flags: c.flags, methods: c.methods });
  assert.match(html, /data-move="2" data-method="WRC_RECT"[^>]*><title>L1: WRC 537 rectangular\. γ 62\.0 \(interpolated, judgement\), β1\/β2 0\.50<\/title>/u);
  assert.match(html, /aria-label="N1: [^"]*, selected\. Method: WRC 537 round\./u);
  assert.doesNotMatch(buildUnrolledHtml(cases, 0), /data-method|<title>N1/u, 'no methods passed: as before');
  const fe = moved(worked, 2, { loadCases: [TORSION] });
  const report = buildVesselReportHtml(fe, { generatedAt: new Date('2026-11-29T00:00:00Z') });
  assert.match(report, /<th>Type and size<\/th><th>Method<\/th>/u);
  assert.match(report, /<td data-method="FE_ONLY"><span class="fe">FE only<\/span><br><small>torsion Mt<\/small><\/td>/u);
  assert.match(report, /class="vunroll__att is-fe" data-move="2" data-flag="fe" data-method="FE_ONLY"/u);
  assert.match(report, /<li class="fe">L1: WRC 537 has no result \(torsion Mt\); FE only\.<\/li>/u);
}, 'the unrolled view and the vessel report name the method');

console.log(`wrc vessel methods: ${passed} checks passed`);
