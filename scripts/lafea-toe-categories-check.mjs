/**
 * Stress categories on the Pipe trunnion and Pipe shoe tabs (roadmap 1.2), on made-up unit results, so every number can
 * be worked by hand: the loads put together with their signs, the pressure, the walls, which section governs, the load
 * types the owner chose on 2026-12-23, the blanks, and the words. The FE's own read-out: wrc-toe-section-fe-check.mjs.
 */
import assert from 'node:assert/strict';
import { sectionFromSurfaces } from '../src/core/stress-categories/index.js';
import { DEFAULT_TRUNNION_CASE } from '../src/app/trunnion/trunnion-case.js';
import { DEFAULT_SHOE_CASE } from '../src/app/shoe/shoe-case.js';
import { trunnionCategories } from '../src/app/stress-categories/trunnion-categories.js';
import { shoeCategories } from '../src/app/stress-categories/shoe-categories.js';
import { categoriesHtml, categoriesReportHtml } from '../src/app/stress-categories/category-view.js';
import { judgedItem, toeItems, toeVerdictId } from '../src/app/convergence/series.js';
import { convergenceHtml } from '../src/app/convergence/convergence-view.js';

const near = (a, b, words) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${words}: ${a} against ${b}`);
const list = (a, b, words) => { assert.equal(a.length, b.length); a.forEach((v, i) => near(v, b[i], `${words} [${i}]`)); };

// 1. The trunnion: Rm 100, pipe 20, pipe and pad 40. Unit stresses are the case's number times the point's weight.
{
  const NAMES = { FA: 1, FL: 2, FC: 3, ML: 4, MC: 5, MT: 6 };
  const WEIGHT = { A: 1, B: -1, C: 2, D: 0.5 };
  const points = (n, places = ['WELD', 'PAD_EDGE']) => places.flatMap((place, k) => ['A', 'B', 'C', 'D'].flatMap((id) => ['u', 'l'].map((s) => ({
    place, location: `${id}${s}`, longitudinal: 1e6, circumferential: 1e6, shear: 1e6, stressIntensity: 1e6, // the hot spots: never to be used here
    section: { circumferential: (n * WEIGHT[id] * (s === 'u' ? 1 : 0.5)) / (k + 1), longitudinal: n * (s === 'u' ? 2 : -1), shear: n / 10 },
  }))));
  const result = (places) => ({ geometry: { Rm: 100, T: 20, Tpad: 40 }, cases: Object.fromEntries(Object.entries(NAMES).map(([name, n]) => [name, { points: points(n, places) }])) });
  // FA 10 kN, FL −8 kN, FC 0, extra ML 1 kN·m, MC 0, MT 2 kN·m: the sum of n·f is 10 − 16 + 4 + 12 = 10. FL × the arm is
  // not added: the FE has FL at the trunnion's end already.
  const c = { ...DEFAULT_TRUNNION_CASE, trunnion: { ...DEFAULT_TRUNNION_CASE.trunnion, arm: 300 }, design: { ...DEFAULT_TRUNNION_CASE.design, pressure: 4, Sh: 100 }, loads: { FA: 10000, FL: -8000, FC: 0, ML: 1000, MC: 0, MT: 2000 } };
  const cat = trunnionCategories(c, result());
  assert.equal(cat.sections.length, 8);
  const weldC = cat.sections.find((s) => s.id === 'WELD-C').section;
  list(weldC.outside, [20 + 20, 20 + 10, 1], 'weld C outside: around 10·2 + p·Rm/T, along 10·2 + p·Rm/2T, shear 10/10');
  list(weldC.inside, [10 + 20, -10 + 10, 1], 'weld C inside');
  assert.equal(weldC.t, 40, 'at the weld the pipe and pad');
  assert.equal(cat.sections.find((s) => s.id === 'PAD_EDGE-C').section.t, 20, 'at the pad\'s edge the pipe');
  assert.deepEqual(cat.items.map((i) => [i.id, i.limit]), [['PM', 100], ['PL', 150], ['PLPBQ', 300]], 'no load type: the row as written, on Sh');
  near(cat.items[0].value, 20, 'Pm on the pipe\'s own wall');
  assert.equal(cat.items[1].sectionId, 'WELD-C');
  assert.equal(cat.items[1].value, weldC.membraneIntensity);
  assert.equal(cat.junction.id, 'WELDED_ATTACHMENT');
  assert.deepEqual(trunnionCategories({ ...c, design: { ...c.design, thermal: true } }, result()).items.map((i) => i.id), ['PLPBQ'], 'thermal: the range only');
  assert.equal(trunnionCategories(c, result(['WELD'])).sections.length, 4, 'no pad, no pad\'s edge');
  // A toe that cannot be read (Cu here): no categories at all, and why; never a highest of the rest.
  const unread = result(); Object.values(unread.cases)[0].points.find((p) => p.location === 'Cu').stressIntensity = NaN;
  assert.deepEqual(Object.keys(trunnionCategories(c, unread)), ['problem']);
  for (const [more, word] of [[{ design: { ...c.design, Sh: '' } }, 'allowable stress S'], [{ design: { ...c.design, pressure: '' } }, 'design pressure'], [{ loads: { ...c.loads, FC: '' } }, 'FC around the pipe']]) {
    const blank = trunnionCategories({ ...c, ...more }, result());
    assert.equal(blank.status, 'INPUT_REQUIRED', word);
    assert.deepEqual(blank.missing, [word]);
    assert.equal(blank.pass, null);
    if (word !== 'allowable stress S') assert.match(categoriesHtml(blank), /left out of the stresses shown until it is entered/u);
    assert.ok(!/NaN|undefined|null/u.test(categoriesHtml(blank)));
  }
  const html = categoriesHtml(cat);
  assert.match(html, /by analogy: the table names no row for a welded attachment/u);
  assert.match(html, /B31\.3 allowable Sh on this tab, not a VIII-2 allowable/u);
  assert.match(html, /own beam stress is taken away/u);
  assert.match(html, /<th>t<\/th>[\s\S]*<td>40\.00 mm<\/td>[\s\S]*<td>20\.00 mm<\/td>/u, 'two walls: each section shows its own');
  assert.match(html, /<td>Weld C<\/td>/u);
  assert.match(categoriesHtml(trunnionCategories({ ...c, design: { ...c.design, thermal: true } }, result())), /<\/strong>, thermal case\./u);
  assert.ok(!/NaN|undefined|null/u.test(html + categoriesReportHtml(cat)));
}

// 2. The shoe: two toes at the shoe and one at the pad's edge. W 10, WL 4, WC 3 kN, 10 bar on Rm 100, t 5: Pm 20.
{
  const st = (place, plate, h, x) => ({ place, plate, edge: 'side', toe: [510, 40], T: place === 'shoe' ? 12 : 5, out: { local: { x: 1e6, h: 1e6, xh: 1e6 }, section: { x, h, xh: 0 } }, in: { local: { x: 1e6, h: 1e6, xh: 1e6 }, section: { x: 0, h: 0, xh: 0 } } });
  const result = {
    geometry: { Rm: 100, t: 5, L: 1000 },
    cases: {
      W: { stations: [st('shoe', 0, 1, 0), st('shoe', 0, 0, 2), st('padEdge', null, 0.5, 0)] },
      WL: { stations: [st('shoe', 0, -5, 0), st('shoe', 0, 0, 1), st('padEdge', null, 0, 0)] },
      WC: { stations: [st('shoe', 0, 2, 0), st('shoe', 0, 0, 0), st('padEdge', null, 0, 0)] },
    },
  };
  const lc = (kind, more = {}) => ({ name: kind, kind, W: 10, WL: 4, WC: 3, pressure: '', ...more });
  const c = { ...DEFAULT_SHOE_CASE, pressure: 10, materials: { Sc: 138, Sh: 100, shoeS: 110 }, cases: ['SUSTAINED', 'THERMAL', 'OCCASIONAL', 'HYDROTEST', 'BLAST', 'OTHER'].map((k) => lc(k)) };
  const all = shoeCategories(c, result);
  const items = (i) => all[i].items.map((x) => [x.id, Number(x.limit.toFixed(9))]);
  assert.deepEqual(items(0), [['PM', 100], ['PL', 150], ['PLPB', 150]], 'sustained');
  assert.deepEqual(items(1), [['PLPBQ', 300]], 'thermal: the range only');
  assert.deepEqual(items(2), [['PM', 133], ['PL', 199.5], ['PLPB', 199.5]], 'occasional: k = 1.33, the case\'s allowable ÷ Sh');
  for (const i of [3, 4, 5]) assert.deepEqual(items(i), items(0), `${c.cases[i].kind} is held as sustained, to Sh`);
  // Toe 1 is worst with WL reversed: 10·1 + 4·5 + 3·2 = 36 outside, 0 inside; with the pressure 20 around and 10 along.
  const total = all[0].items[2];
  near(total.value, 56, 'WL and WC tried both ways, the worst kept');
  near(all[0].items[0].value, 20, 'Pm from bar');
  const s = all[0].sections.find((x) => x.id === total.sectionId);
  assert.equal(s.label, 'Web 1 side, 10 mm along, 40 mm around (WL reversed, WC as entered)');
  near(all[0].items[1].value, sectionFromSurfaces({ outside: [56, 10, 0], inside: [20, 10, 0], t: 12 }).membraneIntensity, 'PL at the same toe');
  assert.ok(all[0].sections.some((x) => x.label.startsWith('Pad edge') && x.section.t === 5), 'the pad\'s edge is listed, on the pipe\'s wall');
  // Each case's own pressure; a load of zero has no direction to try.
  const own = shoeCategories({ ...c, cases: [lc('SUSTAINED', { pressure: 30, WL: 0, WC: 0 })] }, result)[0];
  near(own.items[0].value, 60, 'the case\'s own pressure');
  assert.ok(own.sections.every((x) => !/\(/u.test(x.label)));
  const low = shoeCategories({ ...c, criteria: { ...c.criteria, rules: { ...c.criteria.rules, OCCASIONAL: { a: 0, b: 0.9 } } }, cases: [lc('OCCASIONAL')] }, result)[0];
  assert.equal(low.status, 'INPUT_REQUIRED', 'an occasional allowable below Sh is no factor');
  const html = categoriesHtml(all[3]);
  assert.match(html, /hydrotest case, held as sustained/u);
  assert.match(html, /<td>Web 1 side, 10 mm along, 40 mm around<\/td>/u);
  assert.ok(!/NaN|undefined|null/u.test(all.map((x) => categoriesHtml(x) + categoriesReportHtml(x)).join('')));
}

// 3. What judges them: each mesh's highest, as section stresses (3 %).
{
  const mesh = (m, b) => [{ section: { membraneIntensity: m, surfaceIntensity: b } }, { section: { membraneIntensity: 1, surfaceIntensity: 2 } }];
  const [pl, total] = toeItems([4, 2, 1], [mesh(104, 210), mesh(101, 202), mesh(100.25, 200.1)], { id: '0-' });
  assert.deepEqual([pl.id, pl.judged.quantity, total.id, total.judged.quantity], ['0-category-PL', 'SCL_MEMBRANE_STRESS', '0-category-TOTAL', 'SCL_MEMBRANE_PLUS_BENDING_STRESS']);
  assert.deepEqual(pl.judged.values, [104, 101, 100.25]);
  assert.deepEqual(['PM', 'PL', 'PLPB', 'PLPBQ'].map((id) => toeVerdictId({ id }, '0-')), [null, '0-category-PL', '0-category-TOTAL', '0-category-TOTAL']);
  // Counted beside the tab's own numbers, not among them: the modeller's page shows the same first count.
  const other = judgedItem([4, 2, 1], { id: 'row-0', name: 'SL', values: [104, 101, 100.25], quantity: 'WELD_STRUCTURAL_STRESS' });
  const html = convergenceHtml({ meshes: [1, 2, 3].map((count) => ({ count, label: `${count}` })), items: [other, pl, total] });
  assert.match(html, /convergence-summary">1 of 1 pass<\/span>; behind the stress categories: <span[^>]*>2 of 2 pass</u);
}
console.log('Stress categories on the trunnion and shoe tabs: loads with signs, pressure, walls, load types, blanks and words. PASS');
