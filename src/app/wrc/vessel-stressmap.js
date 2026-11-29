/**
 * Roadmap stage B, step B3: a stress map on the unrolled shell (empirical track).
 *
 * Owner decision 11 (2026-11-29): show a map between the 8 WRC points, labelled as the app's estimate. WRC 537
 * gives stresses at 8 points only (A, B on the longitudinal axis, C, D on the circumferential axis, each on the
 * outside and inside surface); everything between them here is this app's, not WRC 537's:
 * - at an attachment's edge (the pad edge where a pad is fitted), the value blends its two axes by direction,
 *   cos²ψ·SI(A, B) + sin²ψ·SI(C, D), where SI(A, B) is the larger of A and B and SI(C, D) of C and D, on either
 *   surface, over every load case calculated (an envelope). A and B, and C and D, are not placed on a side, so
 *   the map is symmetric about the attachment;
 * - away from the edge it decays to the pressure membrane stress intensity as exp(−d/√(Rm·T)), d the edge gap on
 *   the shell laid flat (as the A4 spacing rule measures it);
 * - where two attachments' zones meet it shows the larger of the two estimates, never their sum: WRC 537 does
 *   not cover attachments close together, and nothing is combined.
 * Attachments that are not calculated, or FE only, have no WRC values and so no map. The map's peak at an
 * attachment equals its governing stress intensity (without a pad; with one, its pad-edge maximum).
 * It reads the results and never changes them. Stresses in MPa, lengths in mm.
 */
import { deriveWrcGeometry } from './wrc-calc.js';
import { footprint } from './vessel-checks.js';
import { roundSig } from './wrc-units.js';

export const BANDS = 7;

/** Stress intensity of a membrane state: the largest of |σh|, |σl| and |σh − σl|. */
const intensity = (h, l) => Math.max(Math.abs(h), Math.abs(l), Math.abs(h - l));

/**
 * One attachment's field, from its case `c` and batch, or null when it has no WRC 537 values or no position.
 * { x, angle, hx, hs, r (its footprint), ab, cd (MPa at the edge on each axis), far (MPa), rm, decay (mm) }.
 */
export function attachmentField(c, batch) {
  const foot = footprint(c);
  if (!foot) return null;
  const ok = batch.cases.filter((x) => x.result.ok);
  if (!ok.length || ok.length < batch.cases.length) return null;
  // The edge the map starts from: the pad edge when there is a pad, else the attachment.
  const rows = ok.flatMap((x) => {
    const loc = x.result.locations.find((l) => l.id === 'PAD_EDGE') ?? x.result.locations[0];
    return loc.result.rows;
  });
  const top = (letters) => Math.max(...rows.filter((r) => letters.includes(r.location[0])).map((r) => r.stressIntensity));
  const g = deriveWrcGeometry(c);
  // Far from the attachment the shell is bare: its pressure stress is the pad edge's, or the attachment's without a pad.
  const bare = ok[0].result.locations.find((l) => l.id === 'PAD_EDGE') ?? ok[0].result.locations[0];
  const p = bare.result.pressureStress ?? { circumferential: 0, longitudinal: 0 };
  return {
    ...foot, ab: top('AB'), cd: top('CD'), far: intensity(p.circumferential, p.longitudinal),
    rm: g.Rm, decay: Math.sqrt(g.Rm * g.T),
  };
}

/** The estimate (MPa) at x mm along and `angle` degrees around, from one field; null inside its footprint. */
export function fieldAt(f, x, angle) {
  const turn = ((angle - f.angle) % 360 + 540) % 360 - 180;
  const ds = (turn * Math.PI / 180) * f.rm;
  const dx = x - f.x;
  const gap = Math.hypot(Math.max(0, Math.abs(dx) - f.hx), Math.max(0, Math.abs(ds) - f.hs)) - f.r;
  if (gap <= 0) return null;
  const d2 = dx * dx + ds * ds;
  const c2 = d2 > 0 ? (dx * dx) / d2 : 1; // cos²ψ, ψ measured from the shell axis
  const edge = Math.max(f.far, c2 * f.ab + (1 - c2) * f.cd);
  return f.far + (edge - f.far) * Math.exp(-gap / f.decay);
}

/**
 * The whole map for the unrolled view's layout (unrolledLayout): cells of `cell` px, each with its band 0…BANDS
 * (0 is drawn as the bare shell), merged into runs along each row. Null when no attachment has a field.
 * Returns { runs: [{ x, y, w, h, band }], max (MPa), far (MPa), fields, mapped: [i…] }.
 */
export function stressMap(cases, batches, layout, { cell = 3 } = {}) {
  if (!layout?.ok) return null;
  const fields = cases.map((c, i) => attachmentField(c, batches[i]));
  const live = fields.filter(Boolean);
  if (!live.length) return null;
  const max = Math.max(...live.map((f) => Math.max(f.ab, f.cd, f.far)));
  if (!(max > 0)) return null;
  const far = Math.max(...live.map((f) => f.far));
  const nx = Math.ceil(layout.plotW / cell);
  const ny = Math.ceil(layout.plotH / cell);
  const runs = [];
  for (let j = 0; j < ny; j += 1) {
    const py = layout.y0 + j * cell;
    const angle = ((j + 0.5) * cell) / layout.sy;
    let start = 0;
    let band = -1;
    const flush = (end) => {
      if (band > 0) runs.push({ x: layout.x0 + start * cell, y: py, w: (end - start) * cell, h: cell, band });
    };
    for (let i = 0; i <= nx; i += 1) {
      let b = -1;
      if (i < nx) {
        const x = ((i + 0.5) * cell) / layout.s;
        let v = far;
        let inside = false;
        for (const f of live) {
          const value = fieldAt(f, x, angle);
          if (value === null) { inside = true; break; }
          if (value > v) v = value;
        }
        b = inside ? 0 : Math.min(BANDS, Math.floor((v / max) * (BANDS + 1)));
      }
      if (b !== band) {
        flush(i);
        start = i;
        band = b;
      }
    }
  }
  return { runs, max, far, fields, mapped: fields.map((f, i) => (f ? i : null)).filter((i) => i !== null) };
}

/** The band edges in MPa, for the legend: band k covers [k, k + 1)·max/(BANDS + 1); the last ends at max. */
export function bandEdges(max) {
  return Array.from({ length: BANDS + 2 }, (_, k) => (k * max) / (BANDS + 1));
}

/** The legend: one swatch per band with its range, in the case's stress units. `fmt(mpa)` formats a value. */
export function mapLegendHtml(map, fmt, unit) {
  const edges = bandEdges(map.max);
  const swatches = Array.from({ length: BANDS }, (_, k) => k + 1)
    .map((b) => `<span class="vmap__key"><i class="vmap__sw vmap__b${b}" aria-hidden="true"></i>${fmt(edges[b])}–${fmt(edges[b + 1])}</span>`).join('');
  return `<div class="vmap__legend" data-role="stress-map-legend" role="note" aria-label="Stress map legend, ${unit}">`
    + `<b>Estimated stress intensity (${unit})</b> <span class="vmap__key"><i class="vmap__sw vmap__b0" aria-hidden="true"></i>under ${fmt(edges[1])}</span>${swatches}</div>`;
}

/** The legend and the caption under the drawing, in display units `u` (two significant figures). */
export function stressMapNote(map, u) {
  const fmt = (mpa) => `${Number(roundSig(mpa / u.mpaPer, 2))}`;
  return `${mapLegendHtml(map, fmt, u.stress)}<p class="vunroll__caption vmap__caption" data-role="stress-map-caption">${MAP_CAPTION}</p>`;
}

export const MAP_CAPTION = 'Stress map: this app\'s estimate, not WRC 537, which gives the 8 points only. At each attachment\'s edge '
  + '(the pad edge where fitted) it blends the WRC 537 stress intensity on its two axes, the larger of A and B along and of C and D '
  + 'around, on either surface and over every load case; away from it, it decays as exp(−d/√(Rm·T)) to the pressure stress. Where '
  + 'zones meet it shows the larger, never the sum. Attachments not calculated, or FE only, have no map.';
