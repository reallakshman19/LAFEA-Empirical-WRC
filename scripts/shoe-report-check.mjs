/**
 * Decision 25, batch 6c (SHOE-B6-AC2): the pipe-shoe report holds every number the calculator shows, each with its
 * method label.
 *
 *  1. Cell by cell, each report table equals the engines' results formatted as on the screen: the summary, every load
 *     case's Kellogg and weld tables and its WRC 537 line, the allowable loads, the supports and the sizes (with their
 *     load factors when asked), and the inputs and criteria.
 *  2. Every load case carries the Kellogg, weld and WRC 537 method labels; the methods list carries the benchmark
 *     status; the example criteria are flagged.
 *  3. With no supports or sizes there are no such sections; a case that cannot run gives a page that lists why; text
 *     typed by the user is escaped.
 */
import assert from 'node:assert/strict';
import { CASE_KINDS, DEFAULT_SHOE_CASE, normalizeShoeCase, runShoeCase } from '../src/app/shoe/shoe-case.js';
import { shoeLimits } from '../src/app/shoe/shoe-limits.js';
import { BENCHMARK_TEXT, KELLOGG_LABEL, WELD_LABEL, WRC_LABEL, buildShoeReportHtml, fmt } from '../src/app/shoe/shoe-report.js';
import { runSizes, sizeFactor } from '../src/app/shoe/shoe-sizes.js';
import { runSupports } from '../src/app/shoe/shoe-supports.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const text = (html) => html.replace(/<[^>]+>/gu, '').replace(/&amp;/gu, '&').replace(/&lt;/gu, '<').replace(/&gt;/gu, '>').replace(/&quot;/gu, '"').replace(/&#39;/gu, "'").replace(/\s+/gu, ' ').trim();
/** The rows (cell texts) of every table with this data-role, in order. */
function tables(html, role) {
  const out = [];
  const re = new RegExp(`<table data-role="${role}">([\\s\\S]*?)</table>`, 'gu');
  for (const m of html.matchAll(re)) {
    out.push([...m[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gu)].slice(1).map((r) => [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gu)].map((c) => text(c[1]))));
  }
  return out;
}
const v = (ratio) => `${fmt(ratio, 2)} ${ratio <= 1 ? 'pass' : 'FAIL'}`;
const count = (html, s) => html.split(s).length - 1;

const job = normalizeShoeCase({
  ...clone(DEFAULT_SHOE_CASE),
  title: 'Rack <b>10"</b> & guide',
  supports: [{ tag: '100', cases: clone(DEFAULT_SHOE_CASE.cases) }, { tag: '110', cases: [{ name: 'Occ', kind: 'OCCASIONAL', W: 25, WL: 30, WC: 21, pressure: '' }] }],
  sizes: [{ label: '6"', outsideDiameter: 168.28, wall: 7.11 }, { label: '10"', outsideDiameter: 273.05, wall: 9.27 }],
});
const html = buildShoeReportHtml(job, { generatedAt: new Date('2026-12-16T12:00:00Z'), appVersion: 'test', sizeFactors: true });
const result = runShoeCase(job);
const S = Number(job.materials.shoeS);

// 1. Cell by cell.
assert.deepEqual(tables(html, 'report-summary')[0], result.cases.map((x) => [x.name, CASE_KINDS[x.kind], fmt(x.allowable, 1), x.worst.where, v(x.worst.ratio), x.wrc.ok ? `${fmt(x.wrc.governing.stressIntensity, 1)} MPa` : 'refused']), 'the summary');
const kellogg = tables(html, 'report-kellogg');
const weld = tables(html, 'report-weld');
assert.equal(kellogg.length, result.cases.length, 'a Kellogg table per load case');
assert.equal(weld.length, result.cases.length, 'a weld table per load case');
result.cases.forEach((x, i) => {
  assert.deepEqual(kellogg[i], x.kellogg.places.map((p) => [p.label, fmt(p.t, 2), fmt(p.T, 2), fmt(p.lineLoads.fL, 1), fmt(p.lineLoads.fC, 1), fmt(p.lineLoads.fA, 1), fmt(p.SL, 1), fmt(p.SC, 1), v(p.ratioSL), v(p.ratioSC)]), `${x.name}: Kellogg`);
  const part = (name, p) => [name, fmt(p.Z_L, 0), fmt(p.Z_C, 0), fmt(p.A, 0), fmt(p.SL, 1), fmt(p.SC, 1), fmt(p.SA, 1), v(p.longitudinal / S), v(p.circumferential / S), fmt(p.maxWL / 1000, 1), fmt(p.maxWC / 1000, 1)];
  assert.deepEqual(weld[i], [part('Weld', x.weld.weld), part('Shoe section', x.weld.section)], `${x.name}: weld and section`);
  assert.ok(text(html).includes(`ML = WL × height = ${fmt(x.kellogg.moments.ML / 1e6, 2)} kN·m, MC = ${fmt(x.kellogg.moments.MC / 1e6, 2)} kN·m`), `${x.name}: the moments`);
  if (x.wrc.ok) assert.ok(text(html).includes(`Governing stress intensity ${fmt(x.wrc.governing.stressIntensity, 1)} MPa`), `${x.name}: WRC 537`);
  else for (const r of x.wrc.reasons) assert.ok(text(html).includes(text(String(r.text ?? r))), `${x.name}: WRC 537's reason`);
});
const limits = shoeLimits(job);
assert.equal(tables(html, 'report-limits').length, 1, 'the allowable loads are in the report');
for (const role of ['report-supports', 'report-sizes', 'report-inputs', 'report-criteria', 'report-plates', 'report-summary']) assert.equal(tables(html, role).length, 1, `${role} is in the report`);
assert.deepEqual(tables(html, 'report-limits')[0].map((r) => [r[0], r[1], r[3], r[4], r[5]]), limits.cases.map((x) => [x.name, `× ${fmt(x.factor, 3)}`, fmt(x.limits.W.value, 1), fmt(x.limits.WL.value, 1), fmt(x.limits.WC.value, 1)]), 'the allowable loads');
const sup = runSupports(job);
assert.deepEqual(tables(html, 'report-supports')[0], sup.supports.map((x) => [x.tag, String(x.cases), v(x.byCheck.Kellogg), v(x.byCheck.Weld), v(x.byCheck['Shoe section']), `${x.worst.where}, "${x.worst.caseName}"`]), 'the supports');
assert.equal(tables(html, 'report-support-loads').length, 2, 'each support\'s loads');
const siz = runSizes(job);
assert.deepEqual(tables(html, 'report-sizes')[0].map((r) => r.slice(0, 8)), siz.sizes.map((x) => {
  const f = sizeFactor(job, x.size);
  return [x.label, fmt(Number(x.size.outsideDiameter), 2), fmt(Number(x.size.wall), 2), v(x.byCheck.Kellogg), v(x.byCheck.Weld), v(x.byCheck['Shoe section']), `${x.worst.where}, "${x.worst.caseName}"`, `× ${fmt(f.factor, 3)} ${f.caseName}`];
}), 'the sizes with their load factors');
assert.equal(tables(buildShoeReportHtml(job), 'report-sizes')[0][0].length, 8, 'no load factor column unless asked');
const inputs = Object.fromEntries(tables(html, 'report-inputs')[0].map((r) => [r[0], r[1]]));
assert.equal(inputs['Pipe outside diameter'], '273.05');
assert.equal(inputs['Pipe mill tolerance'], '12.5 %');
assert.equal(inputs.Arrangement, 'E: I: gussets at both ends, the web in the middle');
assert.equal(inputs['Fillet weld leg'], '6');
assert.deepEqual(tables(html, 'report-criteria')[0].map((r) => r[3]), Object.keys(CASE_KINDS).map((k) => fmt(job.criteria.rules[k].a * job.materials.Sc + job.criteria.rules[k].b * job.materials.Sh, 1)));
assert.equal(tables(html, 'report-plates')[0].length, 3, 'type E has three plates');

// 2. Labels.
const labelled = (s) => count(html, s.replace(/&/gu, '&amp;').replace(/'/gu, '&#39;').replace(/"/gu, '&quot;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;'));
assert.equal(labelled(KELLOGG_LABEL), result.cases.length + 1, 'the Kellogg label on every case and in the methods');
assert.equal(labelled(WELD_LABEL), result.cases.length + 1, 'the weld label on every case and in the methods');
assert.equal(labelled(WRC_LABEL), result.cases.length + 1, 'the WRC 537 label on every case and in the methods');
assert.equal(labelled(BENCHMARK_TEXT), 1, 'the benchmark status');
assert.match(text(html), /an example, not a design basis/u, 'example criteria are flagged');
assert.match(text(html), /^Pipe shoe: Rack <b>10"<\/b> & guide/u);
assert.ok(!html.includes('<b>10"</b>') && html.includes('&lt;b&gt;10&quot;&lt;/b&gt; &amp; guide'), 'typed text is escaped');
assert.match(text(html), /Prepared by \/ date/u);

// 3. Optional sections and a case that cannot run.
const plain = buildShoeReportHtml({ ...clone(DEFAULT_SHOE_CASE) });
assert.equal(tables(plain, 'report-supports').length, 0);
assert.equal(tables(plain, 'report-sizes').length, 0);
const bad = buildShoeReportHtml({ ...clone(DEFAULT_SHOE_CASE), pipe: { ...DEFAULT_SHOE_CASE.pipe, wall: 0 } });
assert.ok(text(bad).includes('Not checked: fix the inputs.') && text(bad).includes('The pipe wall must be more than 0.'), 'a case that cannot run says why');
assert.equal(tables(bad, 'report-kellogg').length, 0);
console.log('PASS shoe-report: every table equals the engines cell by cell as on the screen (summary, Kellogg, weld and section, WRC 537, allowable loads, supports, sizes with load factors, inputs, criteria, plates), every case carries its method labels, the benchmark status and the example flag are there, optional sections only when used, a case that cannot run says why, typed text is escaped');
