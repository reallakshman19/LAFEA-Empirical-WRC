/**
 * Decision 25, batch 5a: a pipe shoe in the 3D modeller, built from the Pipe shoe tab's own shoe (its plates, height,
 * pad and pipe), as ordinary editable features: no second geometry store (the rule of assembly-recipes.js).
 *
 * What it builds on a straight pipe host (an annular sweep along a line), at a station along it and an azimuth around
 * it (180 = underneath, where a shoe usually is):
 *  - each plate as a flat plate standing out from the pipe: a web runs along the pipe (its length along x), a gusset
 *    around it (its length along the local y); both as thick as the plate and as tall as the shoe's height;
 *  - each plate at its own plan position, the plates joined into one body and moved (`-centred`) so the middle of
 *    their footprint is at the station and azimuth, placed on the pipe and trimmed to its outside (the same place-on-surface and trim-exterior every attachment uses);
 *  - with a pad: a rectangle of the pad's length and width wrapped on the pipe as a band of the pad's thickness
 *    (curved-pad, the op the round pads use), a body of its own; and the plates cut by a band of the same thickness
 *    under their own footprint (a separate cutting tool, so the pad itself stays a visible body), so they stand on it.
 *
 * Two named differences from the calculator's plan view (both small, and both how a shoe is built):
 *  - the calculator places plates by arc length around the pipe (y); here plates stand parallel to each other, as a
 *    fabricated shoe does, at the same y measured flat across. Their feet then follow the pipe's curve exactly;
 *  - the pad's width is an arc length in the calculator: here its flat footprint is the chord of that arc, so the
 *    wrapped band covers the same arc.
 * The overlap that every placed attachment needs before its trim is worked out from the footprint (the most the
 * pipe falls away under it, plus 1 mm), not typed.
 * The weld (batch 5c2): with the shoe's weld leg, one weld interface, a fillet of that leg, joining the plates (their
 * trim) to the pipe, the modeller's own convention for any attachment (as its trunnion sample has it), with or without
 * a pad. The modeller's weld op takes a trimmed attachment and a pipe, so the pad's own edge weld to the pipe is not a
 * feature here: the Pipe shoe tab's checks place it (Kellogg at the pad's edge, the shell FE's pad-edge toe).
 * Pure; no DOM. Units: mm and degrees.
 */
import { rectanglePoints } from './rectangular-attachment.js';

const MARGIN = 1;

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** The flat footprint of one plate: { x0, x1, y0, y1 } (x along the pipe, y around it), from its centre line. */
export function plateFootprint(p) {
  const half = num(p.thickness) / 2;
  const L = num(p.length) / 2;
  return p.kind === 'web'
    ? { x0: p.x - L, x1: p.x + L, y0: p.y - half, y1: p.y + half }
    : { x0: p.x - half, x1: p.x + half, y0: p.y - L, y1: p.y + L };
}

/** How far a straight line across a pipe of radius R at half-width `half` falls below its surface: R − √(R² − half²). */
export const sag = (R, half) => R - Math.sqrt(Math.max(R * R - half * half, 0));

/**
 * The problems that stop a shoe being built on this host, as plain sentences (empty when it can be).
 * shoe: { outsideDiameter, plates: [{ kind, x, y, length, thickness }], height, pad: null | { length, width, thickness },
 *   weldLeg (optional: no weld feature without it) }
 */
export function pipeShoeProblems(shoe, host) {
  const out = [];
  if (!(host?.kind === 'annular-sweep' && host.path?.kind === 'line-path')) out.push('Choose a straight pipe as the host: a shoe goes on a straight pipe.');
  const plates = Array.isArray(shoe?.plates) ? shoe.plates : [];
  if (!plates.length) out.push('The shoe has no plates.');
  for (const [i, p] of plates.entries()) {
    if (!['web', 'gusset'].includes(p.kind)) out.push(`Plate ${i + 1}: a plate is a web or a gusset.`);
    if (!(num(p.length) > 0) || !(num(p.thickness) > 0) || !Number.isFinite(num(p.x)) || !Number.isFinite(num(p.y))) out.push(`Plate ${i + 1}: its position, length and thickness must be numbers, the length and thickness more than 0.`);
  }
  if (!(num(shoe?.height) > 0)) out.push('The shoe height must be more than 0.');
  if (shoe?.weldLeg !== undefined && shoe.weldLeg !== null && !(num(shoe.weldLeg) > 0)) out.push('The weld leg must be more than 0.');
  if (out.length) return out;
  const R = host.section.outer;
  const od = num(shoe.outsideDiameter);
  if (Math.abs(od - 2 * R) > 0.5) out.push(`The host pipe's outside diameter is ${(2 * R).toFixed(1)} mm, the shoe's pipe ${od.toFixed(1)} mm: choose the shoe's pipe, or set the shoe's outside diameter.`);
  const pad = shoe.pad;
  if (pad) {
    if (!(num(pad.length) > 0) || !(num(pad.width) > 0) || !(num(pad.thickness) > 0)) out.push('The pad length, width and thickness must be more than 0.');
    else if (num(pad.width) / R >= Math.PI) out.push('The pad wraps more than half way round the pipe: make it narrower.');
    else if (num(pad.thickness) >= num(shoe.height)) out.push('The pad is as thick as the shoe is tall: the plates would have no height.');
  }
  const box = footprintBox(plates);
  if (Math.max(Math.abs(box.y0 - box.yc), Math.abs(box.y1 - box.yc)) >= R) out.push('The shoe is wider than the pipe: its plates reach past its sides.');
  else if (pad && !out.length) {
    const chord = 2 * R * Math.sin(num(pad.width) / (2 * R));
    if (box.x1 - box.x0 > num(pad.length) + 1e-9 || box.y1 - box.y0 > chord + 1e-9) out.push(`The shoe's plates (${(box.x1 - box.x0).toFixed(0)} × ${(box.y1 - box.y0).toFixed(0)} mm) reach past the pad (${num(pad.length).toFixed(0)} × ${num(pad.width).toFixed(0)} mm): make the pad bigger or the shoe smaller.`);
  }
  return out;
}

/** The plates' combined footprint and its middle: { x0, x1, y0, y1, xc, yc }. */
export function footprintBox(plates) {
  const f = plates.map(plateFootprint);
  const box = { x0: Math.min(...f.map((b) => b.x0)), x1: Math.max(...f.map((b) => b.x1)), y0: Math.min(...f.map((b) => b.y0)), y1: Math.max(...f.map((b) => b.y1)) };
  return { ...box, xc: (box.x0 + box.x1) / 2, yc: (box.y0 + box.y1) / 2 };
}

/**
 * The editable features of a pipe shoe on `spec.host`. spec: { host, prefix, station (0–1), azimuth (degrees),
 * shoe } (shoe as in pipeShoeProblems). Returns { features, attachment, host, intent: 'external', pad, plates,
 * overlap, weld }: `weld` the weld interface's id (null without a weld leg), `attachment` is the shoe body (standing on the pad when there is one), `plates` the plate feature ids in
 * the shoe's plate order. Throws a plain Error with every problem when it cannot be built.
 */
export function pipeShoeAssembly(spec, features, values) {
  const host = values.get(spec.host);
  const shoe = spec.shoe;
  const prefix = String(spec.prefix ?? '').trim();
  const problems = [];
  if (!prefix) problems.push('Enter an assembly feature prefix.');
  const station = num(spec.station);
  const azimuth = num(spec.azimuth);
  if (!(station >= 0 && station <= 1)) problems.push('The station is from 0 (one end of the pipe) to 1 (the other).');
  if (!Number.isFinite(azimuth)) problems.push('Enter the azimuth in degrees (180 is underneath).');
  problems.push(...pipeShoeProblems(shoe, host));
  if (problems.length) throw new Error(problems.join(' '));

  const existing = new Set(features.map((f) => f.id));
  const created = [];
  const add = (suffix, op, params = {}, inputs = []) => {
    const id = `${prefix}-${suffix}`;
    if (existing.has(id)) throw new Error(`Assembly feature already exists: ${id}`);
    existing.add(id);
    created.push({ id, op, params, inputs });
    return id;
  };

  const R = host.section.outer;
  const height = num(shoe.height);
  const plates = shoe.plates.map((p) => ({ ...p, x: num(p.x), y: num(p.y) }));
  const box = footprintBox(plates);
  // The pipe falls away most at the footprint's widest point across it; the plates start that far (plus 1 mm) inside.
  const halfWidth = Math.max(Math.abs(box.y0 - box.yc), Math.abs(box.y1 - box.yc));
  const overlap = sag(R, halfWidth) + MARGIN;
  const depth = height + overlap;
  const halfLength = Math.max(box.x1 - box.x0, shoe.pad ? num(shoe.pad.length) : 0) / 2;
  const centre = station * host.path.length;
  if (centre - halfLength < 0 || centre + halfLength > host.path.length) throw new Error(`The shoe${shoe.pad ? ' and its pad' : ''} (${(2 * halfLength).toFixed(0)} mm along the pipe) would run past the end of the ${host.path.length.toFixed(0)} mm pipe at station ${station}: move it, or use a longer pipe.`);

  // Each plate at its own plan position (x, y) and of its own typed length and thickness, so the shoe reads back
  // exactly (pipe-shoe-link.js); then the whole shoe moved so its footprint's middle is at the placement.
  const ids = plates.map((p, i) => {
    const [along, around] = p.kind === 'web' ? [num(p.length), num(p.thickness)] : [num(p.thickness), num(p.length)];
    const body = add(`plate-${i + 1}`, 'polygon-extrude', { points: JSON.stringify(rectanglePoints(along, around)), depth });
    return add(`plate-${i + 1}-at`, 'translate', { dx: p.x, dy: p.y, dz: 0 }, [body]);
  });
  let joined = ids[0];
  for (let i = 1; i < ids.length; i += 1) joined = add(`plates-${i + 1}`, 'union', {}, [joined, ids[i]]);
  const centred = add('centred', 'translate', { dx: 0 - box.xc, dy: 0 - box.yc, dz: 0 }, [joined]);
  const placement = { station, azimuth, offset: -overlap, inclination: 0, roll: 0 };
  const placed = add('placed', 'place-on-surface', placement, [centred, spec.host]);
  let attachment = add('attachment', 'trim-exterior', {}, [placed, spec.host]);
  const weld = num(shoe.weldLeg) > 0 ? add('weld', 'weld-interface', { intent: 'external', weldType: 'fillet', size: num(shoe.weldLeg), tolerance: 0.001 }, [attachment, spec.host]) : null;

  let pad = null;
  if (shoe.pad) {
    const tp = num(shoe.pad.thickness);
    const width = num(shoe.pad.width);
    const chord = 2 * R * Math.sin(width / (2 * R));
    const padOverlap = sag(R, chord / 2) + MARGIN;
    const footprint = add('pad-footprint', 'polygon-extrude', { points: JSON.stringify(rectanglePoints(num(shoe.pad.length), chord)), depth: padOverlap + tp + MARGIN });
    const positioned = add('pad-position', 'place-on-surface', { ...placement, offset: -padOverlap }, [footprint, spec.host]);
    pad = add('reinforcement', 'curved-pad', { bandThickness: tp }, [positioned, spec.host]);
    // The cutting tool: the same band under the plates' own footprint (1 mm beyond it all round).
    const cutHalf = halfWidth + MARGIN;
    const cutOverlap = sag(R, cutHalf) + MARGIN;
    const cutFootprint = add('pad-cut-footprint', 'polygon-extrude', { points: JSON.stringify(rectanglePoints(box.x1 - box.x0 + 2 * MARGIN, 2 * cutHalf)), depth: cutOverlap + tp + MARGIN });
    const cutPosition = add('pad-cut-position', 'place-on-surface', { ...placement, offset: -cutOverlap }, [cutFootprint, spec.host]);
    const cutter = add('pad-cut', 'curved-pad', { bandThickness: tp }, [cutPosition, spec.host]);
    attachment = add('on-pad', 'subtract', {}, [attachment, cutter]);
  }
  return { features: created, updates: [], attachment, host: spec.host, intent: 'external', pad, plates: ids, overlap, weld };
}
