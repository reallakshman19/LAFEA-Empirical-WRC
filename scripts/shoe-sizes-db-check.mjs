/**
 * Every standard size and the report's title block (PR 3 of retiring the shoe workbook; SHOE-STD-AC4, SHOE-STD-AC5).
 * Runs everywhere, CI included.
 *
 *  1. Every standard size: for both tables, every class, two temperatures, with and without a pad, each size row
 *     checks exactly as filling that NPS by hand ("Fill the whole shoe" at that NPS): the same load cases, verdicts,
 *     governing places and ratios.
 *  2. A size row sets only what it gives: its arrangement replaces the shoe's own plates, its own plates replace the
 *     shoe's, its mill tolerance is the pipe's and the pad's, its shoe allowable the shoe's, and its loads go into
 *     every load case; a size without them is the same as before PR 3 (same keys, same case).
 *  3. A pasted size table reads W, WL and WC (kN, or "(N)"), any sign, and refuses words.
 *  4. The report: the title block (only the fields given), the sign-off with the names, where the inputs came from
 *     with what has changed since, and each size's loads and settings. The title block is saved with the project.
 */
import assert from 'node:assert/strict';
import { DEFAULT_SHOE_CASE, MAX_PLATES, REPORT_FIELDS, SIZE_KEYS, normalizeShoeCase, normalizeSize, runShoeCase } from '../src/app/shoe/shoe-case.js';
import { standardShoe, tableClasses, tableSizes } from '../src/app/shoe/shoe-lookup.js';
import { caseForSize, parseShoeSizes, runSizes, sizeLoads, sizeSettings } from '../src/app/shoe/shoe-sizes.js';
import { applyStandardShoe, standardSizes } from '../src/app/shoe/shoe-standard.js';
import { buildShoeReportHtml } from '../src/app/shoe/shoe-report.js';

const results = (r) => (r.ok ? r.cases.map((x) => ({ name: x.name, kind: x.kind, pass: x.pass, worst: x.worst })) : { problems: r.problems });

// 1. Every standard size equals filling that size by hand.
let compared = 0;
let leftOut = 0;
let ran = 0; // checked to a verdict (the rest stop at the same input problem both ways, e.g. D3, D4)
for (const table of ['localStress', 'weld']) {
  for (const cls of tableClasses(table)) {
    for (const tempC of [300, 400]) {
      for (const pad of [true, false]) {
        const choice = { table, cls, nps: 10, pad, pressure: 19.6, tempC, shoeTempC: '' };
        const base = applyStandardShoe(normalizeShoeCase({}), standardShoe(choice));
        const all = standardSizes(choice);
        assert.equal(all.sizes.length + all.notes.filter((n) => n.includes(' left out: ')).length, tableSizes(table, cls).length, `${table} ${cls}: every NPS is a size or a note`);
        if (cls === 'CS' || cls === 'SS') assert.equal(all.sizes.length, tableSizes(table, cls).length, `${table} ${cls} ${tempC} °C: no NPS left out`);
        // A size whose own shoe material has no allowable here is left out, never given another size's allowable.
        const leftNotes = all.notes.filter((n) => n.includes(' left out: '));
        for (const note of leftNotes) assert.match(note, /^NPS [\d.]+ left out: its shoe material \(.+\) has no allowable at \d+ °C, and it is not the shoe's\.$/u);
        // Sizes without loads in the table are named: their pass is for pressure alone.
        const zero = all.sizes.filter((x) => x.W === 0 && x.WL === 0 && x.WC === 0).map((x) => x.label.replace('NPS ', ''));
        const zeroNote = all.notes.find((n) => n.includes('the table gives no loads'));
        if (zero.length) assert.ok(zeroNote?.startsWith(`NPS ${zero.join(', ')}: `), `${table} ${cls}: the sizes without loads are named`); else assert.equal(zeroNote, undefined);
        leftOut += leftNotes.length;
        for (const size of all.sizes) {
          const nps = Number(size.label.replace('NPS ', ''));
          assert.ok(size.source.includes(`NPS ${nps}`), 'each size says where it came from');
          const byRow = runShoeCase(caseForSize(base, size));
          const byHand = runShoeCase(applyStandardShoe(base, standardShoe({ ...choice, nps })));
          if (byHand.ok) ran += 1;
          if (cls === 'CS' && tempC === 300) assert.ok(byRow.ok, `${table} CS NPS ${nps} at 300 °C is checked to a verdict`);
          assert.deepEqual(results(byRow), results(byHand), `${table} ${cls} NPS ${nps}, ${tempC} °C, pad ${pad}: the size row is the NPS filled by hand`);
          compared += 1;
        }
      }
    }
  }
}
assert.ok(compared > 700, `compared ${compared} sizes`);
assert.ok(ran >= 200, `${ran} of ${compared} sizes checked to a verdict`);
// The weld table's sizes carry the weld sheet's plates; the local table's an arrangement.
const weldSizes = standardSizes({ table: 'weld', cls: 'CS', nps: 10, pad: true, pressure: 19.6, tempC: 300 }).sizes;
assert.ok(weldSizes.every((s) => Array.isArray(s.plates) && s.plates.length > 0), 'weld table: own plates');
const localSizes = standardSizes({ table: 'localStress', cls: 'CS', nps: 10, pad: true, pressure: 19.6, tempC: 300 }).sizes;
assert.ok(localSizes.every((s) => s.type && !s.plates), 'local table: an arrangement');
assert.deepEqual(new Set(localSizes.map((s) => s.type)), new Set(['A', 'E', 'F']), 'the NPS rule gives A, E and F');

// 2. What a size row sets.
const shoeWithPlates = normalizeShoeCase({ ...DEFAULT_SHOE_CASE, shoe: { ...DEFAULT_SHOE_CASE.shoe, plates: weldSizes[3].plates } });
const plain = normalizeSize({ label: 'NPS 6', outsideDiameter: 168.28, wall: 7.11 });
assert.deepEqual(Object.keys(plain), ['label', ...SIZE_KEYS], 'a plain size has the keys it had before');
assert.deepEqual(caseForSize(DEFAULT_SHOE_CASE, plain).cases, normalizeShoeCase(DEFAULT_SHOE_CASE).cases, 'a plain size keeps the loads');
assert.ok(Array.isArray(caseForSize(shoeWithPlates, plain).shoe.plates), 'a plain size keeps the own plates');
const typed = caseForSize(shoeWithPlates, normalizeSize({ label: 'x', type: 'F' }));
assert.equal(typed.shoe.type, 'F');
assert.equal(typed.shoe.plates, null, 'an arrangement replaces the own plates');
const plated = caseForSize(DEFAULT_SHOE_CASE, normalizeSize({ label: 'x', type: 'A', plates: weldSizes[0].plates }));
assert.deepEqual(plated.shoe.plates, normalizeSize({ plates: weldSizes[0].plates }).plates, 'own plates replace the arrangement');
const extra = caseForSize(DEFAULT_SHOE_CASE, normalizeSize({ label: 'x', millTolerance: { value: 0.3, unit: 'mm' }, shoeS: 77, W: 5, WL: -2, WC: 0 }));
assert.deepEqual([extra.pipe.millTolerance, extra.pad.millTolerance], [{ value: 0.3, unit: 'mm' }, { value: 0.3, unit: 'mm' }], 'mill tolerance: pipe and pad');
assert.equal(extra.materials.shoeS, 77);
assert.ok(extra.cases.every((x) => x.W === 5 && x.WL === -2 && x.WC === 0), 'the loads go into every load case, 0 and negative too');
const someLoads = caseForSize(DEFAULT_SHOE_CASE, normalizeSize({ label: 'x', W: 9 }));
assert.deepEqual(someLoads.cases.map((x) => [x.W, x.WL, x.WC]), DEFAULT_SHOE_CASE.cases.map((x) => [9, x.WL, x.WC]), 'a blank load keeps the case\'s own');
assert.equal(normalizeSize({ label: 'x', type: 'Q' }).type, undefined, 'an unknown arrangement is dropped');
assert.equal(normalizeSize({ label: 'x', plates: Array(MAX_PLATES + 5).fill(weldSizes[0].plates[0]) }).plates.length, MAX_PLATES);
const saved = normalizeShoeCase(JSON.parse(JSON.stringify(normalizeShoeCase({ ...DEFAULT_SHOE_CASE, sizes: weldSizes }))));
assert.deepEqual(saved.sizes, weldSizes, 'a saved project keeps every size as it was');
assert.deepEqual(sizeSettings(normalizeSize({ label: 'x', outsideDiameter: 100, type: 'E', W: 1 })), [['OD', '100'], ['Arrangement', 'E'], ['W', '1']]);
assert.equal(sizeLoads(plain), '');
assert.equal(sizeLoads(normalizeSize({ label: 'x', W: 1.23456, WC: 2 })), '1.235 / — / 2');

// 3. Pasted loads.
const paste = parseShoeSizes('Size\tOD\tWall\tW\tWL (N)\tWC\n6"\t168.28\t7.11\t12\t-3500\t0\n8"\t219.08\t8.18\t\t\t\n');
assert.deepEqual(paste.problems, []);
assert.deepEqual([paste.sizes[0].W, paste.sizes[0].WL, paste.sizes[0].WC], [12, -3.5, 0], 'kN, N → kN, any sign');
assert.equal(normalizeSize(paste.sizes[1]).W, undefined, 'a blank load is the shoe\'s own');
const pastedRun = runSizes({ ...DEFAULT_SHOE_CASE, sizes: paste.sizes });
assert.equal(pastedRun.count, 2);
assert.ok(parseShoeSizes('Size\tOD\tW\nA\t100\tten\n').problems.some((p) => p.includes('a load in kN')), 'a word is refused');
assert.ok(parseShoeSizes('Size\tOD\tW (lbf)\nA\t100\t1\n').problems.some((p) => p.includes('force unit')), 'an unknown force unit is refused');

// 4. The report.
const job = applyStandardShoe(normalizeShoeCase({ title: 'Rack 3' }), standardShoe({ table: 'localStress', cls: 'CS', nps: 10, pad: true, pressure: 19.6, tempC: 300 }));
const titled = normalizeShoeCase({ ...job, report: { calcNo: 'CALC-001', revision: 'B', project: 'Test unit', preparedBy: 'A. Engineer', checkedBy: '', approvedBy: '', date: '', extra: 'x' } });
assert.deepEqual(Object.keys(titled.report), Object.keys(REPORT_FIELDS), 'only the title block\'s own fields');
assert.equal(normalizeShoeCase({ report: { project: 'p'.repeat(300) } }).report.project.length, 120);
assert.deepEqual(normalizeShoeCase(JSON.parse(JSON.stringify(titled))).report, titled.report, 'the title block is saved with the project');
const edited = { ...titled, shoe: { ...titled.shoe, height: 250 } };
const html = buildShoeReportHtml(edited, { generatedAt: new Date(0) });
const block = /<table data-role="report-titleblock">(.*?)<\/table>/su.exec(html)?.[1] ?? '';
for (const text of ['Calculation no.', 'CALC-001', 'Revision', 'Project', 'Test unit', 'Prepared by']) assert.ok(block.includes(text), `title block: ${text}`);
assert.ok(!block.includes('Checked by') && !block.includes('Date'), 'title block: only the fields given');
assert.ok(html.indexOf('report-titleblock') < html.indexOf('report-verdict'), 'the title block is at the top');
assert.ok(html.includes('<div>Prepared by: A. Engineer / date</div>') && html.includes('<div>Checked by / date</div>') && !html.includes('Approved by'), 'sign-off');
assert.ok(!buildShoeReportHtml(job).includes('report-titleblock'), 'no title block when none is given');
const sources = /<table data-role="report-sources">(.*?)<\/table>/su.exec(html)?.[1] ?? '';
assert.ok(/From the database: Local-stress table \(older\): NPS 10 CS/u.test(html), 'the report says where the shoe came from');
assert.ok(html.includes('Changed since: Height to the load line 200 → 250'), 'and what has changed since');
assert.ok(/<tr class="gov"><td>The shoe \(arrangement, plates, height, weld leg\)<\/td><td>[^<]*NPS 10[^<]*<\/td><td>changed since<\/td>/u.test(sources), 'the shoe row is marked changed');
assert.ok(/<tr><td>Mill tolerance<\/td><td>rule: NPS up to 24<\/td><td>as filled<\/td><\/tr>/u.test(sources), 'the mill tolerance\'s rule');
assert.ok(/<tr><td>Sc, pipe cold allowable<\/td><td>[^<]+<\/td><td>as filled<\/td><\/tr>/u.test(sources), 'each allowable\'s source');
assert.ok(sources.includes('Load cases'), 'the load cases\' source');
const allSizes = normalizeShoeCase({ ...titled, sizes: localSizes.slice(0, 4) });
const sizedHtml = buildShoeReportHtml(allSizes);
const sizeTable = /<table data-role="report-sizes">(.*?)<\/table>/su.exec(sizedHtml)?.[1] ?? '';
assert.ok(sizeTable.includes('W / WL / WC, kN'), 'the sizes table shows each size\'s loads');
assert.ok(sizeTable.includes('Arrangement A') && sizeTable.includes('Mill tolerance 12.5 %'), 'and what each size sets');
assert.ok(!buildShoeReportHtml({ ...titled, sizes: [plain] }).includes('W / WL / WC, kN'), 'no loads column without loads');

console.log(`PASS shoe-sizes-db-check: ${compared} standard sizes equal filling them by hand (${ran} to a verdict, the rest stopped at the same input problem); ${leftOut} small duplex and CRA sizes left out with a note (their own shoe material has no allowable at the temperature) (both tables, every class, 300 and 400 °C, with and without a pad); size settings, pasted loads and the report's title block and sources as specified.`);
