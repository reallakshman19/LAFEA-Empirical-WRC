/**
 * Canvas step A4: checks on the vessel layout (roadmap stage A, empirical track).
 *
 * 1. Spacing (owner decision 9, 2026-11-28). Two attachments are too close when the edge gap between their
 *    footprints is under 2.5·√(Rm·T). The footprint is the pad when there is one, else the attachment. Rm and
 *    T are the shell's mean radius and corroded thickness, as the calculator derives them. The gap is measured
 *    on the shell laid flat: along the axis, and around as arc length on the mean radius, the shorter way
 *    round. This rule is the app's choice: WRC 537 has no rule for attachments close together (§4.5). It is a
 *    warning only. Each attachment is still checked on its own, and nothing is combined.
 * 2. Range. An attachment that the calculator does not calculate for some load case: γ or β outside the
 *    curves, the §4.5.2 length and end-distance rules, or input errors. The reasons are the calculator's own.
 *
 * Reads the cases and never changes them. Lengths in mm.
 */
import { calculateWrc537Cases, deriveWrcGeometry, isSphereShell } from './wrc-calc.js';
import { sketchGeometry } from './vessel-sketch.js';
import { unitSystem } from './wrc-units.js';
import { attachmentMethod } from './vessel-methods.js';

export const SPACING_FACTOR = 2.5;

/** The spacing limit for the shell: 2.5·√(Rm·T) in mm, with Rm and T; null when the shell is not usable. */
export function spacingLimit(c) {
  const g = deriveWrcGeometry(c);
  if (!(g.Rm > 0 && g.T > 0)) return null;
  return { limit: SPACING_FACTOR * Math.sqrt(g.Rm * g.T), Rm: g.Rm, T: g.T };
}

/**
 * An attachment's footprint on the flattened shell: its centre (x along, θ in degrees around) and its
 * shape as a rectangle core (half sizes hx along, hs around) grown by a radius r. A rectangle is a core with
 * r = 0, and a circle a point core with r = D/2. Null when it has no size or no position along.
 */
export function footprint(c) {
  const g = sketchGeometry(c);
  if (!g.attachmentOk || !g.stationOk) return null;
  const along = g.pad ? g.padAlong : g.along;
  const around = g.pad ? g.padAround : g.around;
  const rect = g.kind === 'RECTANGULAR';
  return { x: g.x, angle: g.angle, hx: rect ? along / 2 : 0, hs: rect ? around / 2 : 0, r: rect ? 0 : along / 2 };
}

/** Edge gap in mm between two footprints on a shell of mean radius Rm; zero or less when they touch or overlap. */
export function edgeGap(a, b, Rm) {
  const turn = Math.abs(a.angle - b.angle) % 360;
  const ds = (Math.min(turn, 360 - turn) * Math.PI / 180) * Rm;
  const dx = Math.abs(a.x - b.x);
  // The gap between two rounded rectangles: the gap between their cores, less both radii.
  return Math.hypot(Math.max(0, dx - a.hx - b.hx), Math.max(0, ds - a.hs - b.hs)) - a.r - b.r;
}

/**
 * Every check on the vessel. `cases` are every attachment's case (one shell). `batches` (optional) are their
 * calculateWrc537Cases results, as checkVessel already has them.
 * Returns { rule, pairs, close, nearest, unplaced, blocked, flags }:
 * - rule: { limit, Rm, T } or null;
 * - pairs: every placed pair { a, b, gap, overlap, close }, a < b; close: those under the limit;
 * - nearest[i]: { other, gap, overlap } or null;
 * - unplaced: indices with no size or no position along (their spacing is not checked);
 * - blocked[i]: the calculator's reasons, without repeats, over the load cases it refuses ([] when none);
 * - flags[i]: 'bad' (not calculated), 'fe' (FE only: a lug WRC 537 refuses for limits FE has not got),
 *   'close' (too close to another), or null;
 * - methods[i]: the method for the attachment and why (stage B2, vessel-methods.js).
 */
export function vesselChecks(cases, batches = cases.map((c) => calculateWrc537Cases(c))) {
  const n = cases.length;
  // Step E1: attachments on a sphere or head have no position on the layout, so their spacing is not checked.
  const sphere = n > 0 && isSphereShell(cases[0]);
  const rule = n && !sphere ? spacingLimit(cases[0]) : null;
  const feet = cases.map((c) => (sphere ? null : footprint(c)));
  const pairs = [];
  if (rule) {
    for (let a = 0; a < n; a += 1) {
      for (let b = a + 1; b < n; b += 1) {
        if (!feet[a] || !feet[b]) continue;
        const gap = edgeGap(feet[a], feet[b], rule.Rm);
        pairs.push({ a, b, gap: Math.max(0, gap), overlap: gap <= 0, close: gap < rule.limit });
      }
    }
  }
  const nearest = cases.map((_, i) => pairs
    .filter((p) => p.a === i || p.b === i)
    .reduce((best, p) => (best && best.gap <= p.gap ? best : { other: p.a === i ? p.b : p.a, gap: p.gap, overlap: p.overlap }), null));
  const blocked = batches.map((batch) => [...new Set(batch.cases.filter((c) => !c.result.ok).flatMap((c) => c.result.reasons.map((r) => r.text)))]);
  const close = pairs.filter((p) => p.close);
  // Stage B2: the method for each attachment. A lug WRC 537 refuses only for limits the FE model has not got is
  // "FE only", not "not calculated".
  const methods = cases.map((c, i) => attachmentMethod(c, batches[i]));
  const flags = cases.map((_, i) => {
    if (blocked[i].length) return methods[i].kind === 'FE_ONLY' ? 'fe' : 'bad';
    return close.some((p) => p.a === i || p.b === i) ? 'close' : null;
  });
  const unplaced = n > 1 && !sphere ? feet.map((f, i) => (f ? null : i)).filter((i) => i !== null) : [];
  return { rule, pairs, close, nearest, unplaced, blocked, flags, methods, sphere };
}

/** A length for these messages: whole mm in SI, 0.1 in in US. */
export function gapLabel(mm, u) {
  const k = u.id === 'SI' ? 1 : 10;
  return `${Math.round((mm / u.mmPer) * k) / k} ${u.length}`;
}

const nameOf = (cases, i) => String(cases[i]?.attachmentName ?? '').trim() || `Attachment ${i + 1}`;

/** The spacing rule in words, with its value for this shell. */
export function ruleText(rule, u) {
  return `edge gap at least 2.5·√(Rm·T) = ${gapLabel(rule.limit, u)}`;
}

/**
 * The checks as messages, worst first: [{ level: 'bad' | 'close' | 'note' | 'ok', text, attachments: [i…] }].
 * With one attachment there is nothing to list: the results already explain why it is not calculated.
 */
export function vesselMessages(cases, checks) {
  const u = unitSystem(cases[0] ?? {});
  const out = [];
  if (cases.length < 2) return out;
  checks.blocked.forEach((reasons, i) => {
    if (!reasons.length) return;
    if (checks.methods?.[i]?.kind === 'FE_ONLY') {
      out.push({ level: 'fe', attachments: [i], text: `${nameOf(cases, i)}: WRC 537 has no result (${checks.methods[i].short}); FE only.` });
      return;
    }
    const more = reasons.length > 1 ? ` (and ${reasons.length - 1} more reason${reasons.length > 2 ? 's' : ''})` : '';
    out.push({ level: 'bad', attachments: [i], text: `${nameOf(cases, i)} is not calculated: ${reasons[0]}${more}` });
  });
  for (const p of checks.close) {
    const pair = `${nameOf(cases, p.a)} and ${nameOf(cases, p.b)}`;
    out.push({
      level: 'close', attachments: [p.a, p.b],
      text: p.overlap
        ? `${pair} overlap: their footprints (pads where fitted) touch or cross.`
        : `${pair} are ${gapLabel(p.gap, u)} apart edge to edge, under 2.5·√(Rm·T) = ${gapLabel(checks.rule.limit, u)}.`,
    });
  }
  for (const i of checks.unplaced) {
    out.push({ level: 'note', attachments: [i], text: `${nameOf(cases, i)} has no position along the shell${sketchGeometry(cases[i]).lengthOk ? '' : ' (no cylinder length given)'}, so its spacing is not checked.` });
  }
  if (checks.rule && !checks.close.length && checks.pairs.length) {
    out.push({ level: 'ok', attachments: [], text: `Spacing: every pair of placed attachments has an ${ruleText(checks.rule, u)}.` });
  }
  return out;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** The selected attachment's spacing in one sentence of HTML, for the report; '' with one attachment or no rule. */
export function spacingSentence(cases, checks, i) {
  if (cases.length < 2 || !checks.rule) return '';
  const u = unitSystem(cases[i] ?? {});
  const rule = `Spacing rule used by this app (WRC 537 has none): ${ruleText(checks.rule, u)}.`;
  const near = checks.nearest[i];
  const self = esc(nameOf(cases, i));
  if (!footprint(cases[i])) return `${rule} ${self} has no position along the shell, so its spacing was not checked.`;
  if (!near) return `${rule} No other attachment has a position along the shell, so ${self}'s spacing was not checked.`;
  const other = esc(nameOf(cases, near.other));
  if (near.overlap) return `${rule} <b>${self} overlaps ${other}.</b>`;
  const gap = `${self} is ${gapLabel(near.gap, u)} from the nearest attachment, ${other}`;
  return near.gap < checks.rule.limit ? `${rule} <b>${gap}: too close.</b>` : `${rule} ${gap}.`;
}
