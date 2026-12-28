/**
 * The Pipe shoe tab's shell FE in stress categories (roadmap 1.2), one set for each load case: the pipe's sections at
 * every weld toe the FE reads (beside the plates and at the pad's edge), WL and WC tried both ways, with the pressure's
 * thin-shell membrane stress added on the pipe's own wall. Only the sections that govern are kept. The owner's choices
 * (2026-12-23): sustained, hydrotest, blast and other cases take the sustained rule; an occasional case the same with
 * k = its allowable ÷ Sh; a thermal case the range limit only; S is the tab's Sh, S_PS the value typed or 3·Sh. Pure; no DOM. MPa.
 */
import { sectionFromSurfaces, stressCategories, withMembrane } from '../../core/stress-categories/index.js';
import { CASE_KINDS, allowableFor, normalizeShoeCase } from '../shoe/shoe-case.js';
import { feShoeFromCase } from '../shoe/shoe-fe-compare.js';
import { wrcPressureStress } from '../wrc/wrc-pressure.js';
import { ALLOWABLE_NOTE, BEAM_NOTE, badSps, pressureNote } from './notes.js';

const value = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
const LOAD_TYPE = Object.freeze({ THERMAL: 'OPERATING', OCCASIONAL: 'OCCASIONAL' });
const SIGNS = Object.freeze([[1, 1], [1, -1], [-1, 1], [-1, -1]]);

/** Where a toe is, in words; the directions of WL and WC in brackets. */
function toeWords(st, kinds, L, [a, b], loads) {
  const what = st.plate === null || st.plate === undefined ? 'Pad edge' : `${kinds[st.plate] === 'gusset' ? 'Gusset' : 'Web'} ${st.plate + 1} ${st.edge}`;
  const way = [['WL', a], ['WC', b]].filter(([key]) => loads[key]).map(([key, s]) => `${key} ${s > 0 ? 'as entered' : 'reversed'}`).join(', ');
  return `${what}, ${(st.toe[0] - L / 2).toFixed(0)} mm along, ${st.toe[1].toFixed(0)} mm around${way ? ` (${way})` : ''}`;
}

/** raw: the tab's case; result: one mesh's solveShoeFe. Returns the categories of each load case, in order. */
export function shoeCategories(raw, result) {
  const c = normalizeShoeCase(raw);
  const { Rm, t, L } = result.geometry;
  const Sh = value(c.materials.Sh);
  const SPS = value(c.materials.Sps);
  const kinds = feShoeFromCase(c).plates.map((plate) => plate.kind);
  const stations = result.cases.W.stations;
  return c.cases.map((lc) => {
    const loads = { W: value(lc.W) || 0, WL: value(lc.WL) || 0, WC: value(lc.WC) || 0 };
    const bar = value(lc.pressure) ?? value(c.pressure);
    const pressure = bar === null ? null : bar / 10;
    const p = wrcPressureStress({ pressure: pressure || 0, Rm, T: t });
    const best = {}; // place → { membraneIntensity, surfaceIntensity }: the section where each is highest
    const signs = SIGNS.filter(([a, b]) => (a > 0 || loads.WL) && (b > 0 || loads.WC));
    stations.forEach((st, i) => signs.forEach(([a, b], j) => {
      const f = { W: loads.W, WL: a * loads.WL, WC: b * loads.WC };
      const stress = (sf) => ['h', 'x', 'xh'].map((key) => Object.keys(f).reduce((s, n) => s + f[n] * result.cases[n].stations[i][sf].section[key], 0));
      const section = withMembrane(sectionFromSurfaces({ outside: stress('out'), inside: stress('in'), t: st.T }), [p.circumferential, p.longitudinal, 0]);
      const place = (best[st.place] ??= {});
      for (const key of ['membraneIntensity', 'surfaceIntensity']) {
        if (!place[key] || section[key] > place[key].section[key]) place[key] = { id: `${i}-${j}`, label: toeWords(st, kinds, L, [a, b], loads), section };
      }
    }));
    const sections = [...new Map(Object.values(best).flatMap((place) => Object.values(place)).map((s) => [s.id, s])).values()];
    const thermal = lc.kind === 'THERMAL';
    const loadType = LOAD_TYPE[lc.kind] ?? 'SUSTAINED';
    const kind = CASE_KINDS[lc.kind] ?? CASE_KINDS.OTHER;
    return {
      ...stressCategories({
        junction: 'WELDED_ATTACHMENT', sections, general: p.circumferential, loadType, S: Sh, SPS,
        k: loadType === 'OCCASIONAL' ? allowableFor(lc.kind, c.criteria, c.materials) / Sh : 1,
        needs: [...(loadType === 'OPERATING' ? badSps(SPS) : []), ...(pressure === null ? ['pressure'] : [])],
      }),
      basis: thermal ? 'thermal case' : loadType === 'SUSTAINED' && lc.kind !== 'SUSTAINED' ? `${kind.toLowerCase()} case, held as sustained` : kind.toLowerCase(),
      axes: ['around', 'along'],
      notes: [
        ALLOWABLE_NOTE,
        ...(loadType === 'OCCASIONAL' ? ['k is this case\'s allowable in your criteria divided by Sh.'] : []),
        pressureNote(pressure), BEAM_NOTE,
        'WL and WC are tried both ways at every toe the FE reads; the sections listed are the ones that govern.',
        ...(stations.some((s) => s.place === 'padEdge') ? ['At the shoe the wall is the pipe and pad as one plate; the pad\'s edge takes the same row.'] : []),
        'The corners of plates are not classified, as the stress there grows with the mesh.',
      ],
    };
  });
}
