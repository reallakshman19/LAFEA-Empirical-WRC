/**
 * Roadmap 2.1: "Open in modeller" both ways for a lug (a rectangular attachment) on the WRC 537 tab, which WRC 537
 * refuses for torsion, for thin footprints and for a term's β. The pattern is the trunnion's (trunnion-link.js).
 *
 * What travels, both ways: the shell's outside diameter, nominal wall and length; the lug's footprint (along and around
 * the shell), its distance from the end and its angle. Nothing else: corrosion, loads, pressure, allowables and the pad
 * stay on the tab. The tab's lug has no height, so the one drawn is for the picture only and never comes back.
 * A rectangular pad is not drawn; it stays on the tab and in the shell FE.
 *
 * A shell length or a position left blank on the tab is drawn as the shell FE takes it (8·Rm long, the lug half way),
 * noted on the trim (`tabLug`), and comes back blank unless it was edited.
 *
 * Exact: everything comes back bit for bit. The position is read through a product, so a value within 1e-9 mm of the
 * tab's is the tab's own. No solver here: lug-link-fe.js gives the tab's own FE input. Pure; no DOM. mm and degrees.
 */
import { createDocument, createEvaluator } from './document.js';
import { operations } from './analytic-operations.js';
import { assemblyLinks } from './assembly-links.js';
import { buildAssembly } from './assembly-recipes.js';
import { alignedFootprint } from './rectangular-attachment.js';
import { PIPE_IDS, clean } from './pipe-shoe-link.js';
import { trunnionOverlap } from './trunnion-link.js';
import { caseFor, cleanAngle } from '../wrc/vessel-model.js';
import { deriveWrcGeometry, hasPad, isRectangular } from '../wrc/wrc-calc.js';

export const LUG_PREFIX = 'lug';
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const same = (a, b) => Math.abs(a - b) <= 1e-9;

/** The model of the lug selected in the tab's vessel: { features, attachment, name, padOnTab, lengthBlank }. Throws a plain Error. */
export function lugModel(vessel) {
  const c = caseFor(vessel);
  const name = c.attachmentName;
  if (c.shellType !== 'CYLINDER') throw new Error('The shell on the WRC 537 tab is a sphere or a head: the modeller takes a lug on a cylinder only.');
  if (!isRectangular(c)) throw new Error(`${name}, the attachment selected on the WRC 537 tab, is not a rectangular one: select a lug there first.`);
  const [od, wall, along, around] = [c.shellOutsideDiameter, c.shellThickness, c.attachmentLength, c.attachmentWidth].map(num);
  if (!(od > 0) || !(wall > 0) || wall >= od / 2) throw new Error('The shell needs an outside diameter and a wall more than 0, the wall less than half the diameter.');
  if (!(along > 0) || !(around > 0)) throw new Error('The lug needs a length along the shell and a width around it more than 0.');
  if (around >= od) throw new Error('The lug must be narrower than the shell.');
  const lengthBlank = !(num(c.cylinderLength) > 0);
  const length = lengthBlank ? 8 * deriveWrcGeometry(c).Rm : num(c.cylinderLength);
  if (!(length > 0)) throw new Error('The corrosion allowance leaves no wall.');
  const stationBlank = lengthBlank || !Number.isFinite(num(c.attachmentStation));
  const at = stationBlank ? length / 2 : num(c.attachmentStation);
  if (!(at >= 0 && at <= length)) throw new Error('The lug is past the end of the shell.');
  const pipe = [
    { id: PIPE_IDS.section, op: 'annulus', params: { outerRadius: od / 2, thickness: wall }, inputs: [] },
    { id: PIPE_IDS.path, op: 'line-path', params: { length }, inputs: [] },
    { id: PIPE_IDS.pipe, op: 'sweep-annulus', params: {}, inputs: [PIPE_IDS.section, PIPE_IDS.path] },
  ];
  const overlap = trunnionOverlap(od / 2, around / 2);
  const recipe = buildAssembly({
    kind: 'rectangular-attachment', host: PIPE_IDS.pipe, prefix: LUG_PREFIX, station: at / length, azimuth: cleanAngle(c.attachmentAngle), offset: -overlap, inclination: 0, roll: 0,
    along, around, height: Math.max(along, around) + overlap,
  }, pipe, createEvaluator(operations).evaluate(createDocument(pipe, 0)).values);
  const tabLug = { name, ...(lengthBlank ? { length } : {}), ...(stationBlank ? { stationBlank } : {}) };
  const features = [...pipe, ...recipe.features].map((f) => (f.id === recipe.attachment ? { ...f, params: { ...f.params, tabLug } } : f));
  return { features, attachment: recipe.attachment, name, padOnTab: hasPad(c), lengthBlank };
}

/** The rectangular attachments in a model, by the id of the trimmed attachment: on a pipe (a pipe shoe is no rectangle). */
export function lugIds(features) {
  return assemblyLinks(features)
    .filter((l) => l.rectangle && l.host.op === 'sweep-annulus' && !l.welds.some((w) => w.params.intent === 'penetrating'))
    .map((l) => l.trim.id);
}

/**
 * The lug `id` in a model, as the tab takes it: { name (the tab's attachment it came from, or null), outsideDiameter,
 * wall, length, station, along, around, angle }; length and station are undefined where the tab's blank still stands.
 * Throws a plain Error naming every problem when the model is no longer a lug the tab can take.
 */
export function readLug(features, id = `${LUG_PREFIX}-attachment`) {
  const l = lugIds(features).includes(id) ? assemblyLinks(features).find((x) => x.trim.id === id) : null;
  if (!l) throw new Error(`There is no rectangular attachment "${id}" on a pipe in this model: open a lug from the WRC 537 tab, or build one with the assembly tool.`);
  if (l.hostSection?.op !== 'annulus' || l.hostPath?.op !== 'line-path') throw new Error('The lug is not on a straight pipe made here (an annulus swept along a line): the tab can only take a lug on such a pipe.');
  const p = l.placement.params;
  const problems = [];
  const footprint = alignedFootprint(l.rectangle, { ...p, inclination: 0 });
  if (num(p.inclination) !== 0) problems.push(`The lug is inclined ${p.inclination}°: the tab's lug stands square to the shell.`);
  if (!footprint) problems.push(`The lug is turned ${p.roll}° about its own axis: the tab's lug is in line with the shell.`);
  if (!(l.rectangle.height + num(p.offset) > 0)) problems.push('The lug does not reach out of the pipe.');
  if (problems.length) throw new Error(problems.join(' '));
  const drawn = num(l.hostPath.params.length);
  const at = clean(num(p.station) * drawn);
  const { name = null, length, stationBlank } = l.trim.params.tabLug ?? {};
  const middle = same(at, drawn / 2);
  const untouched = Number.isFinite(length) && same(length, drawn) && middle;
  return {
    name, outsideDiameter: 2 * num(l.hostSection.params.outerRadius), wall: num(l.hostSection.params.thickness),
    length: untouched ? undefined : drawn, station: untouched || (stationBlank && middle) ? undefined : at,
    along: footprint.length, around: footprint.width, angle: cleanAngle(p.azimuth),
  };
}

/** Which of the vessel's attachments a lug from the model is: the one it came from, or else the selected one. */
export function lugTarget(vessel, read) {
  const cases = vessel.attachments.map((_, i) => caseFor(vessel, i));
  if (cases[0].shellType !== 'CYLINDER') throw new Error('The shell on the WRC 537 tab is a sphere or a head: a lug from the modeller sits on a cylinder.');
  const from = cases.findIndex((c) => read.name !== null && c.attachmentName === read.name && isRectangular(c));
  if (from >= 0) return from;
  if (isRectangular(cases[vessel.active])) return vessel.active;
  throw new Error('Select a rectangular attachment on the WRC 537 tab first: the lug goes into it.');
}

/** The tab's vessel with the model's lug in it, that lug selected. Only what changed is written, so an unchanged one comes back as it was. */
export function mergeLug(vessel, read) {
  const next = structuredClone(vessel);
  next.active = lugTarget(vessel, read);
  const lug = next.attachments[next.active];
  const setIf = (obj, key, value) => { if (value !== undefined && !same(num(obj[key]), value)) obj[key] = value; };
  setIf(next.shell, 'shellOutsideDiameter', read.outsideDiameter);
  setIf(next.shell, 'shellThickness', read.wall);
  setIf(next.shell, 'cylinderLength', read.length);
  setIf(lug, 'attachmentLength', read.along);
  setIf(lug, 'attachmentWidth', read.around);
  setIf(lug, 'attachmentStation', read.station);
  if (!same(cleanAngle(lug.attachmentAngle), read.angle)) lug.attachmentAngle = read.angle;
  return next;
}

/** What the lug from the model changed on the tab: [{ what, was, now }], in plain words. A shell size is every attachment's. */
export function lugChanges(before, after) {
  const all = after.attachments.length > 1 ? ` (shared by all ${after.attachments.length} attachments)` : '';
  const { attachmentName } = after.attachments[after.active];
  const shell = (key) => (v) => v.shell[key];
  const lug = (key) => (v) => v.attachments[after.active][key];
  return [
    [`Shell outside diameter, mm${all}`, shell('shellOutsideDiameter')], [`Shell wall, mm${all}`, shell('shellThickness')], [`Shell length, mm${all}`, shell('cylinderLength')],
    [`${attachmentName} length along the shell, mm`, lug('attachmentLength')], [`${attachmentName} width around the shell, mm`, lug('attachmentWidth')],
    [`${attachmentName} distance from the end, mm`, lug('attachmentStation')], [`${attachmentName} angle, degrees`, lug('attachmentAngle')],
  ].map(([what, of]) => ({ what, was: String(of(before) ?? '') || 'blank', now: String(of(after)) })).filter((r) => r.was !== r.now && !(r.was === 'blank' && r.now === ''));
}
