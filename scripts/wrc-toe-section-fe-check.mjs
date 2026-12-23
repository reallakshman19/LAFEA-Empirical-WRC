/**
 * The section read at the weld toe by the trunnion's and the shoe's shell FE (roadmap 1.2), on the tabs' example cases:
 *  1. it does not depend on the mesh: the coarse mesh within 3 % (the core's limit for a section stress) of the numbers
 *     recorded on the shown mesh in docs/STRESS-CATEGORIES.md;
 *  2. it is not the hot spot, but near it;
 *  3. the hot spots are the same as before it was added: held by wrc-pipe-trunnion-fe-check and shoe-fe-check.
 */
import assert from 'node:assert/strict';
import { DEFAULT_TRUNNION_CASE } from '../src/app/trunnion/trunnion-case.js';
import { combineFe, feTrunnionInput } from '../src/app/trunnion/trunnion-compare.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { DEFAULT_SHOE_CASE } from '../src/app/shoe/shoe-case.js';
import { feShoeFromCase } from '../src/app/shoe/shoe-fe-compare.js';
import { solveShoeFe } from '../src/app/shoe/shoe-fe.js';
import { trunnionCategories } from '../src/app/stress-categories/trunnion-categories.js';
import { shoeCategories } from '../src/app/stress-categories/shoe-categories.js';

const within = (a, b, tol, words) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${words}: ${a.toFixed(2)}, recorded ${b}`);
{
  // The loads alone: the example's pressure (Pm 211 MPa) would hide them.
  const c = { ...DEFAULT_TRUNNION_CASE, design: { ...DEFAULT_TRUNNION_CASE.design, pressure: 0 } };
  const r = solveTrunnionFe(feTrunnionInput(c), { level: 0 });
  // The shown mesh with the shell core's DISPLACEMENT rule (2026-12-22); before: A 9.63, B 7.29, C 8.08, D 7.37.
  const RECORDED = { 'WELD-A': 10.92, 'WELD-B': 8.49, 'WELD-C': 9.45, 'WELD-D': 8.36 };
  const hot = combineFe(r, c).rows;
  for (const s of trunnionCategories(c, r).sections.filter((x) => RECORDED[x.id])) {
    within(s.section.surfaceIntensity, RECORDED[s.id], 0.03, s.id);
    const [place, at] = s.id.split('-');
    const spot = Math.max(...hot.filter((h) => h.place === place && h.location.startsWith(at)).map((h) => h.signed.stressIntensity));
    const ratio = s.section.surfaceIntensity / spot;
    assert.ok(ratio > 0.9 && ratio < 1.35 && Math.abs(ratio - 1) > 1e-6, `${s.id}: ${ratio.toFixed(3)} of the hot spot`);
  }
}
{
  const r = solveShoeFe(feShoeFromCase(DEFAULT_SHOE_CASE), { level: 0 });
  // The shown mesh with the DISPLACEMENT rule (2026-12-22); before: [22.5, 35.0], [51.0], [28.4, 68.6].
  const RECORDED = [[23.2, 35.1], [52.0], [30.9, 71.8]];
  shoeCategories(DEFAULT_SHOE_CASE, r).forEach((c, k) => {
    assert.equal(c.pass, true);
    c.items.filter((i) => i.id !== 'PM').forEach((i, n) => within(i.value, RECORDED[k][n], 0.03, `${DEFAULT_SHOE_CASE.cases[k].name} ${i.id}`));
  });
}
console.log('The toe sections of the trunnion and shoe FE: within 3 % of the shown mesh\'s on the coarse one, and near the hot spots. PASS');
