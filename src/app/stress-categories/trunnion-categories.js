/**
 * The Pipe trunnion tab's shell FE in stress categories (roadmap 1.2): the pipe's sections at the weld toe and at the
 * pad's edge, at the four axis points, for the loads as entered, with the pressure's thin-shell membrane stress added
 * (on the pipe's own wall, as Kellogg takes it). The owner's choices (2026-12-23): no load type on this tab, so the row
 * applies as written, and a thermal case is held to the range limit only; S is the tab's Sh, S_PS the value typed or 3·Sh. Pure; no DOM. MPa.
 */
import { sectionFromSurfaces, stressCategories, withMembrane } from '../../core/stress-categories/index.js';
import { TRUNNION_FIELDS, normalizeTrunnionCase } from '../trunnion/trunnion-case.js';
import { unitFactors } from '../trunnion/trunnion-compare.js';
import { weldToeRead } from '../trunnion/trunnion-fe.js';
import { wrcPressureStress } from '../wrc/wrc-pressure.js';
import { ALLOWABLE_NOTE, BEAM_NOTE, badSps, pressureNote } from './notes.js';

const PLACES = Object.freeze({ WELD: 'Weld', PAD_EDGE: 'Pad edge' });
const value = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

/** raw: the tab's case; result: one mesh's solveTrunnionFe. { problem } where the weld toe cannot be read on every side. */
export function trunnionCategories(raw, result) {
  if (!weldToeRead(result)) return { problem: 'No stress categories: the section at the weld toe beside the trunnion (C and D) cannot be read, so the highest is not known.' };
  const c = normalizeTrunnionCase(raw);
  const { Rm, T, Tpad } = result.geometry;
  const pressure = value(c.design.pressure);
  const p = wrcPressureStress({ pressure: pressure || 0, Rm, T });
  const blankLoads = TRUNNION_FIELDS.loads.filter(([path]) => value(c.loads[path.split('.')[1]]) === null).map(([, label]) => label);
  const factors = Object.fromEntries(Object.entries(unitFactors(c)).map(([name, f]) => [name, Number.isFinite(f) ? f : 0]));
  const points = result.cases.FA.points;
  const stress = (i) => ['circumferential', 'longitudinal', 'shear'].map((key) => Object.entries(factors).reduce((s, [name, f]) => s + f * result.cases[name].points[i].section[key], 0));
  const at = new Map(points.map((q, i) => [`${q.place}:${q.location}`, i]));
  const sections = [...new Set(points.map((q) => q.place))].flatMap((place) => ['A', 'B', 'C', 'D'].map((id) => ({
    id: `${place}-${id}`, label: `${PLACES[place]} ${id} (${id === 'A' || id === 'B' ? 'along' : 'around'} the pipe)`,
    section: withMembrane(sectionFromSurfaces({ outside: stress(at.get(`${place}:${id}u`)), inside: stress(at.get(`${place}:${id}l`)), t: place === 'WELD' ? Tpad : T }), [p.circumferential, p.longitudinal, 0]),
  })));
  const thermal = Boolean(c.design.thermal);
  const SPS = value(c.design.Sps);
  return {
    ...stressCategories({
      junction: 'WELDED_ATTACHMENT', sections, general: p.circumferential, loadType: thermal ? 'OPERATING' : '', S: value(c.design.Sh), SPS,
      needs: [...badSps(SPS), ...(pressure === null ? ['design pressure'] : []), ...blankLoads],
    }),
    ...(thermal ? { basis: 'thermal case' } : {}),
    axes: ['around', 'along'],
    notes: [
      ALLOWABLE_NOTE, ...(pressure === null ? [] : [pressureNote(pressure)]), BEAM_NOTE, 'The loads are as entered, with their signs.',
      ...(blankLoads.length || pressure === null ? ['A blank load or pressure is left out of the stresses shown until it is entered.'] : []),
      ...(Tpad > T ? ['At the weld the wall is the pipe and pad as one plate; the pad\'s edge takes the same row.'] : []),
    ],
  };
}
