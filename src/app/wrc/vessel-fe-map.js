/**
 * Phase 7, step 7.2: the shell-FE stress field on the unrolled shell, drawn next to the stage B3 estimate.
 *
 * FE track only. It reads FE results the panel already holds (vessel-fe.js runs and their cached results) and
 * the estimate's scale; it never changes the estimate, the WRC 537 results or the vessel.
 * - Each attachment's FE field is its own model's patch around it (decision 14), in (s, x): s around the shell on
 *   the mean radius, x along it, from the attachment centre (nozzle-shell.js, lug-shell.js).
 * - Over the load cases solved, and both surfaces, each element shows its largest stress intensity: an envelope,
 *   as the estimate is. The FE has no pressure and no Kn/Kb (as the cross-check), so it is not the same quantity
 *   as the estimate far from the attachment.
 * - Placed on the unrolled shell: x = station + x, angle = angle − s/Rm. A result's x is along the shell from the station
 *   end (nozzle-shell.js, shellwards). Its +s is the way positive Vc pushes the shell. The forces typed act on the pipe and
 *   the shell gets their reverse (shell-loads.js), so that is c = n × L, against the way the angle grows (dn/dθ = L × n = −c).
 * - Colours: the estimate's bands (stressMap's max, BANDS + 1 steps), so a colour means the same stress in both
 *   drawings. FE above the estimate's top is drawn in its own colour and said so in the legend. With no estimate
 *   (no attachment has WRC 537 values), the FE's own maximum sets the scale.
 * Stresses in MPa, lengths in mm.
 */
import { BANDS, bandEdges } from './vessel-stressmap.js';
import { positionOf } from './vessel-unrolled.js';
import { insideAttachment, triangleAt } from './fe-contour.js';
import { roundSig } from './wrc-units.js';

const DEG = 180 / Math.PI;
const r2 = (v) => Math.round(v * 100) / 100;

/**
 * One FE field per attachment that has at least one solved load case. `solved` is [{ index, caseIndex, run, result }]
 * (a run from vesselFeRuns with its cached result). `caseCounts[i]` is how many load cases attachment i has.
 * Returns [{ index, triangles: [{ v, value }], solved: [caseIndex…], total, max, rm, field (for triangleAt) }].
 */
export function feFields(solved, caseCounts) {
  const byIndex = new Map();
  for (const s of solved) {
    if (!s.result?.field?.triangles?.length) continue;
    if (!byIndex.has(s.index)) byIndex.set(s.index, []);
    byIndex.get(s.index).push(s);
  }
  const out = [];
  for (const [index, list] of [...byIndex.entries()].sort((a, b) => a[0] - b[0])) {
    const base = list[0].result.field;
    // Same attachment, same geometry, so the same mesh: an envelope element by element.
    const same = list.filter((s) => s.result.field.triangles.length === base.triangles.length);
    const triangles = base.triangles.map((t, k) => ({
      v: t.v,
      value: Math.max(...same.map((s) => Math.max(s.result.field.triangles[k].u, s.result.field.triangles[k].l))),
    }));
    const rm = list[0].result.geometry?.meanRadius ?? list[0].run.reference.geometry.Rm;
    out.push({
      index, triangles, rm,
      solved: same.map((s) => s.caseIndex).sort((a, b) => a - b),
      total: caseCounts[index] ?? same.length,
      max: Math.max(...triangles.map((t) => t.value)),
      // fe-contour's helpers read { triangles: [{ v, u, l }], attachmentRadius | attachment }.
      field: { ...base, triangles: triangles.map((t) => ({ v: t.v, u: t.value, l: t.value })) },
    });
  }
  return out;
}

/** The scale both drawings share: the estimate's top when there is an estimate, else the FE's own. */
export function sharedScaleMax(map, fields) {
  if (map?.max > 0) return map.max;
  const fe = Math.max(0, ...fields.map((f) => f.max));
  return fe > 0 ? fe : null;
}

/** Band of a value on the shared scale (as stressMap: band k covers [k, k + 1)·max/(BANDS + 1)); 'over' above the top. */
export function feBand(value, max) {
  if (value > max * (1 + 1e-9)) return 'over';
  return Math.min(BANDS, Math.floor((value / max) * (BANDS + 1)));
}

/**
 * The FE fields as SVG paths in the unrolled layout's pixels, one path per band: [{ band, d }]. Each triangle is
 * moved a whole turn up or down so its centre is on the drawing; the drawing clips what crosses the cut.
 */
export function feMapPaths(fields, cases, layout, max) {
  if (!layout?.ok || !(max > 0)) return [];
  const groups = new Map();
  for (const f of fields) {
    const p = positionOf(layout, cases[f.index]);
    for (const t of f.triangles) {
      const band = feBand(t.value, max);
      if (band === 0) continue; // under the lowest band: the bare shell, as in the estimate
      const pts = [0, 2, 4].map((k) => ({ x: p.x + t.v[k + 1], a: p.y - (t.v[k] / f.rm) * DEG }));
      const centre = (pts[0].a + pts[1].a + pts[2].a) / 3;
      const shift = centre < 0 ? 360 : centre >= 360 ? -360 : 0;
      const d = `M${pts.map((q) => `${r2(layout.x0 + q.x * layout.s)} ${r2(layout.y0 + (q.a + shift) * layout.sy)}`).join('L')}Z`;
      if (!groups.has(band)) groups.set(band, []);
      groups.get(band).push(d);
    }
  }
  const order = (b) => (b === 'over' ? BANDS + 1 : b);
  return [...groups.entries()].sort((a, b) => order(a[0]) - order(b[0])).map(([band, ds]) => ({ band, d: ds.join('') }));
}

/**
 * What the FE says at x mm along and `angle` degrees around: { index, value (MPa) } from the attachment whose
 * patch holds the point (the largest where patches overlap), { index, inside: true } inside a footprint, or null
 * outside every FE patch.
 */
export function feProbeAt(fields, cases, layout, x, angle) {
  let best = null;
  for (const f of fields) {
    const p = positionOf(layout, cases[f.index]);
    const turn = ((angle - p.y) % 360 + 540) % 360 - 180;
    const s = (-turn / DEG) * f.rm;
    const dx = x - p.x;
    if (insideAttachment(f.field, s, dx)) return { index: f.index, inside: true, value: null };
    const t = triangleAt(f.field, s, dx);
    if (t && (!best || t.u > best.value)) best = { index: f.index, inside: false, value: t.u };
  }
  return best;
}

/** The legend under the FE drawing: the estimate's bands, plus the colour above its top, in display units. */
export function feMapLegendHtml(max, fields, u) {
  const fmt = (mpa) => `${Number(roundSig(mpa / u.mpaPer, 2))}`;
  const edges = bandEdges(max);
  const swatches = Array.from({ length: BANDS }, (_, k) => k + 1)
    .map((b) => `<span class="vmap__key"><i class="vmap__sw vmap__b${b}" aria-hidden="true"></i>${fmt(edges[b])}–${fmt(edges[b + 1])}</span>`).join('');
  const feMax = Math.max(...fields.map((f) => f.max));
  const over = feMax > max * (1 + 1e-9)
    ? `<span class="vmap__key"><i class="vmap__sw vmap__bover" aria-hidden="true"></i>above ${fmt(max)} (FE peak ${fmt(feMax)})</span>` : '';
  return `<div class="vmap__legend" data-role="fe-map-legend" role="note" aria-label="FE map legend, ${u.stress}">`
    + `<b>Shell FE stress intensity (${u.stress})</b> <span class="vmap__key"><i class="vmap__sw vmap__b0" aria-hidden="true"></i>under ${fmt(edges[1])}</span>${swatches}${over}</div>`;
}

/** Which load cases each attachment's FE covers, in one sentence; `name(i)` and `caseName(i, k)` format. */
export function feCoverageText(fields, caseCounts, name) {
  const shown = fields.map((f) => `${name(f.index)} ${f.solved.length === f.total ? (f.total === 1 ? 'its load case' : `all ${f.total} load cases`) : `${f.solved.length} of ${f.total} load cases`}`);
  const missing = caseCounts.map((n, i) => (n > 0 && !fields.some((f) => f.index === i) ? name(i) : null)).filter(Boolean);
  return `FE shown for ${shown.join(', ')}.${missing.length ? ` No FE yet for ${missing.join(', ')}.` : ''}`;
}

export const FE_MAP_CAPTION = 'Shell FE: each attachment\'s own FE model, solved on request (Shell FE for every attachment, below). '
  + 'Each element shows the larger of its two surfaces over the load cases solved. The FE has no pressure and no Kn/Kb, '
  + 'and covers only a patch around each attachment; attachments close together do not affect each other in it. '
  + 'Same colours as the estimate above, so a colour means the same stress in both.';
