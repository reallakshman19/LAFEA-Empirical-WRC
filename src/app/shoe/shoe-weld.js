/**
 * Decision 25, batch 2b: the weld and the shoe's own section, as the owner's shoe workbook checks them.
 *
 * The plates (shoe-model.js) are rectangles on the pipe: a web is `length` along the pipe and `thickness` around it, a
 * gusset the other way. Their footprint is the union of the rectangles:
 * - the fillet weld runs all round the footprint's outline. Treated as lines (weld-outline.js), with a throat of
 *   h/√2 for a fillet of leg h: Z = (h/√2)·I/c, A = (h/√2)·perimeter;
 * - the shoe's own section is the footprint's area: A, and Z = I/c of the area.
 * Stresses: SL = ML/ZL, SC = MC/ZC, SA = W/A; each of SL + SA and SC + SA must be at most the allowable (the shoe
 * material's hot allowable in the workbook). The largest horizontal loads keep SA and scale the bending to fill the
 * allowable: WL·(S − SA)/SL, WC·(S − SA)/SC.
 * Exact for any arrangement of rectangles: the union is cut into cells on the grid of all rectangle edges.
 * Units: N, mm, MPa. Pure: no DOM.
 */
import { outlineProperties } from './weld-outline.js';

/** The rectangles of the plates: { x0, x1, y0, y1 } (x along the pipe, y around it). */
export function plateRectangles(plates) {
  return (plates ?? []).map((p) => {
    const half = Number(p.length) / 2;
    const t = Number(p.thickness) / 2;
    return p.kind === 'gusset'
      ? { x0: p.x - t, x1: p.x + t, y0: p.y - half, y1: p.y + half }
      : { x0: p.x - half, x1: p.x + half, y0: p.y - t, y1: p.y + t };
  });
}

/** The footprint (union of rectangles): its filled grid cells, its area properties and its outline's segments. */
export function footprint(rectangles) {
  const xs = [...new Set(rectangles.flatMap((r) => [r.x0, r.x1]))].sort((a, b) => a - b);
  const ys = [...new Set(rectangles.flatMap((r) => [r.y0, r.y1]))].sort((a, b) => a - b);
  const inside = (x, y) => rectangles.some((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);
  const filled = (i, j) => i >= 0 && j >= 0 && i < xs.length - 1 && j < ys.length - 1
    && inside((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
  const cells = [];
  for (let i = 0; i < xs.length - 1; i += 1) for (let j = 0; j < ys.length - 1; j += 1) if (filled(i, j)) cells.push([i, j]);
  if (!cells.length) throw new Error('The shoe has no plate with an area: give each plate a length and a thickness.');
  let area = 0; let sx = 0; let sy = 0;
  for (const [i, j] of cells) {
    const a = (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
    area += a; sx += a * (xs[i] + xs[i + 1]) / 2; sy += a * (ys[j] + ys[j + 1]) / 2;
  }
  const xBar = sx / area; const yBar = sy / area;
  let IL = 0; let IC = 0; let cL = 0; let cC = 0;
  const segments = [];
  for (const [i, j] of cells) {
    const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
    const w = x1 - x0; const h = y1 - y0;
    IL += (h * w ** 3) / 12 + w * h * ((x0 + x1) / 2 - xBar) ** 2; // about the axis across the pipe: x distances
    IC += (w * h ** 3) / 12 + w * h * ((y0 + y1) / 2 - yBar) ** 2; // about the pipe's axis: y distances
    cL = Math.max(cL, Math.abs(x0 - xBar), Math.abs(x1 - xBar));
    cC = Math.max(cC, Math.abs(y0 - yBar), Math.abs(y1 - yBar));
    if (!filled(i - 1, j)) segments.push({ x1: x0, y1: y0, x2: x0, y2: y1 });
    if (!filled(i + 1, j)) segments.push({ x1: x1, y1: y0, x2: x1, y2: y1 });
    if (!filled(i, j - 1)) segments.push({ x1: x0, y1: y0, x2: x1, y2: y0 });
    if (!filled(i, j + 1)) segments.push({ x1: x0, y1: y1, x2: x1, y2: y1 });
  }
  return { area, xBar, yBar, IL, IC, cL, cC, segments };
}

/** The three shoe sections of the workbook's weld sheet: web d × b1, with gussets b2 × b1 at its ends (B) and middle (C). */
export function weldSectionPreset(type, { d, b1, b2 }) {
  const web = { id: 'web-1', kind: 'web', x: 0, y: 0, length: d, thickness: b1 };
  const gusset = (id, x) => ({ id, kind: 'gusset', x, y: 0, length: b2, thickness: b1 });
  const end = d / 2 - b1 / 2;
  const plates = { A: [web], B: [web, gusset('gusset-1', -end), gusset('gusset-2', end)], C: [web, gusset('gusset-1', -end), gusset('gusset-2', 0), gusset('gusset-3', end)] }[type];
  if (!plates) throw new Error(`Unknown weld section "${type}": choose A, B or C.`);
  return plates;
}

/**
 * The weld and section check. Input: plates, weld leg h (mm), height from the pipe to the line of the horizontal
 * loads (mm), loads { W, WL, WC } (N), allowable (MPa). Returns { weld, section } each with { Z_L, Z_C, A, SL, SC, SA,
 * longitudinal, circumferential, pass, maxWL, maxWC }, and `pass` for both.
 */
export function shoeWeldCheck({ plates, weldLeg, height, loads, allowable }) {
  const fp = footprint(plateRectangles(plates));
  const line = outlineProperties(fp.segments);
  const throat = Number(weldLeg) / Math.SQRT2;
  // Sizes: a fillet and a plate carry a load either way, so a negative (uplift or reversed) load is as bad as a
  // positive one and never takes stress away (batch 3c).
  const ML = Math.abs(Number(loads.WL) || 0) * Number(height);
  const MC = Math.abs(Number(loads.WC) || 0) * Number(height);
  const W = Math.abs(Number(loads.W) || 0);
  const S = Number(allowable);
  const part = (ZL, ZC, A) => {
    const SL = ML / ZL; const SC = MC / ZC; const SA = W / A;
    return {
      Z_L: ZL, Z_C: ZC, A, SL, SC, SA, longitudinal: SL + SA, circumferential: SC + SA,
      pass: SL + SA <= S && SC + SA <= S,
      maxWL: SL > 0 ? (Math.abs(Number(loads.WL)) * (S - SA)) / SL : Infinity,
      maxWC: SC > 0 ? (Math.abs(Number(loads.WC)) * (S - SA)) / SC : Infinity,
    };
  };
  const weld = part(throat * line.IL / line.cL, throat * line.IC / line.cC, throat * line.length);
  const section = part(fp.IL / fp.cL, fp.IC / fp.cC, fp.area);
  return { weld, section, pass: weld.pass && section.pass, footprint: fp, outline: line };
}
