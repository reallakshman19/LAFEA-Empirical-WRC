/**
 * Pure IIW structural hot-spot fatigue adapters across all 5 shell-FE models:
 * Pipe shoe, Pipe trunnion, Branch connection, WRC Nozzle, and WRC Lug. No DOM.
 */
import { iiwHotSpotRangeFromTensor, stressRangeTensor } from '../../core/fatigue/index.js';
import { unitFactors } from '../trunnion/trunnion-compare.js';
import { resolveBranchPair, resolveShoePair, resolveTrunnionPair } from './fatigue-state.js';
import { NOZZLE_LOC_NAMES, buildBasis, evaluateRowAcrossMeshes, pointToTensor, summarizeRows } from './spot-eval.js';

function shoeStationDeltaTensor(result, dLoads, k, sf) {
  const sW = result.cases.W.stations[k];
  const sWL = result.cases.WL.stations[k];
  const sWC = result.cases.WC.stations[k];
  const comp = (field) => dLoads.W * sW[sf].total[field] + dLoads.WL * sWL[sf].total[field] + dLoads.WC * sWC[sf].total[field];
  const x = comp('x');
  const h = comp('h');
  const xh = comp('xh');
  return { perp: sW.across === 'x' ? x : h, para: sW.across === 'x' ? h : x, shear: xh };
}

/**
 * IIW hot-spot fatigue evaluation for the Pipe shoe shell FE.
 * Uses `total` structural surface stresses (global pipe beam bending retained) rather than Kellogg `local`.
 */
export function evaluateShoeFatigue({ results, tabState, state }) {
  const list = Array.isArray(results) ? results : [results];
  const shownIndex = Math.max(0, Math.min(list.length, 2) - 1);
  const shown = list[shownIndex];
  const { label1, loads1, label2, loads2 } = resolveShoePair(state, tabState?.cases ?? []);
  const dLoads = { W: loads1.W - loads2.W, WL: loads1.WL - loads2.WL, WC: loads1.WC - loads2.WC };
  const stations = shown.cases.W.stations;
  const groups = new Map();

  for (let k = 0; k < stations.length; k += 1) {
    const st = stations[k];
    for (const sf of ['out', 'in']) {
      const gKey = `${st.place}-${st.across}-${sf}`;
      const delta = shoeStationDeltaTensor(shown, dLoads, k, sf);
      const val = iiwHotSpotRangeFromTensor(delta).deltaSigmaMpa;
      const prev = groups.get(gKey);
      if (!prev || val > prev.val) groups.set(gKey, { k, st, sf, gKey, val });
    }
  }

  const order = ['shoe-x-out', 'shoe-x-in', 'shoe-h-out', 'shoe-h-in', 'padEdge-x-out', 'padEdge-x-in', 'padEdge-h-out', 'padEdge-h-in'];
  const counts = list.map((r) => r.mesh.unknowns);
  const plateKind = (idx) => (idx === null || idx === undefined ? 'pad' : `${tabState?.shoe?.plates?.[idx]?.kind ?? 'plate'} ${idx + 1}`);
  const rows = [...groups.values()]
    .sort((a, b) => order.indexOf(a.gKey) - order.indexOf(b.gKey))
    .map(({ st, sf, gKey }) => {
      const tensorsByMesh = list.map((r) => {
        const idx = r.cases.W.stations.findIndex((s) => s.place === st.place && s.plate === st.plate && s.edge === st.edge && s.across === st.across);
        return idx >= 0 ? shoeStationDeltaTensor(r, dLoads, idx, sf) : { perp: 0, para: 0, shear: 0 };
      });
      const dirWord = st.across === 'x' ? 'along pipe' : 'around pipe';
      const placeWord = st.place === 'padEdge' ? 'Pad edge' : 'Shoe toe';
      const sfWord = sf === 'out' ? 'outside' : 'inside';
      return evaluateRowAcrossMeshes({
        key: gKey,
        label: `${placeWord}, ${dirWord} (${sfWord})`,
        locationNote: `${plateKind(st.plate)}, ${st.edge === 'end' ? 'beyond end' : 'beside side'}`,
        surface: sfWord,
        effectiveThicknessMm: st.T,
        tensorsByMesh,
        shownIndex,
        meshCounts: counts,
        state,
      });
    });

  return {
    model: 'shoe',
    title: 'Pipe shoe',
    statePair: { label1, loads1, label2, loads2 },
    meshesCount: list.length,
    basis: buildBasis(),
    rows,
    summary: summarizeRows(rows),
  };
}

/**
 * IIW hot-spot fatigue evaluation for the Pipe trunnion shell FE.
 * Uses `totalLongitudinal` (beam bending retained), `circumferential`, and `shear`.
 */
export function evaluateTrunnionFatigue({ results, tabState, state }) {
  const list = Array.isArray(results) ? results : [results];
  const shownIndex = Math.max(0, Math.min(list.length, 2) - 1);
  const shown = list[shownIndex];
  const { label1, loads1, label2, loads2 } = resolveTrunnionPair(state, tabState?.loads);
  const f1 = unitFactors({ ...tabState, loads: loads1 });
  const f2 = state.state2Mode === 'ZERO' ? { FA: 0, FL: 0, FC: 0, ML: 0, MC: 0, MT: 0 } : unitFactors({ ...tabState, loads: loads2 });
  const df = Object.fromEntries(Object.keys(f1).map((k) => [k, f1[k] - f2[k]]));
  const counts = list.map((r) => r.mesh.unknowns);
  const basePts = shown.cases.FA.points;

  const rows = basePts.map((pt, i) => {
    const tensorsByMesh = list.map((r) => {
      const sum = (field) => Object.keys(df).reduce((s, n) => s + df[n] * r.cases[n].points[i][field], 0);
      return pointToTensor({ totalLongitudinal: sum('totalLongitudinal'), circumferential: sum('circumferential'), shear: sum('shear') }, pt.location);
    });
    const g = shown.geometry;
    const tEff = pt.place === 'PAD_EDGE' ? g.T : (g.pad ? g.Tpad : g.T);
    const placeWord = pt.place === 'PAD_EDGE' ? 'Pad edge' : 'Weld toe';
    const axWord = NOZZLE_LOC_NAMES[pt.location[0]] ?? '';
    const sfWord = pt.location.endsWith('u') ? 'outside' : 'inside';
    return evaluateRowAcrossMeshes({
      key: `${pt.place}:${pt.location}`,
      label: `${pt.location} (${placeWord}, ${sfWord})`,
      locationNote: `${placeWord}, ${axWord}`,
      surface: sfWord,
      effectiveThicknessMm: tEff,
      tensorsByMesh,
      shownIndex,
      meshCounts: counts,
      state,
    });
  });

  return {
    model: 'trunnion',
    title: 'Pipe trunnion',
    statePair: { label1, loads1, label2, loads2 },
    meshesCount: list.length,
    basis: buildBasis(),
    rows,
    summary: summarizeRows(rows),
  };
}

/**
 * IIW hot-spot fatigue evaluation for the Branch connection shell FE.
 * Uses unit `ML, MC, MT` (1 kN·m) structural hot-spot cases with `totalLongitudinal` retained.
 */
export function evaluateBranchFatigue({ results, state }) {
  const list = Array.isArray(results) ? results : [results];
  const shownIndex = Math.max(0, Math.min(list.length, 2) - 1);
  const shown = list[shownIndex];
  const { label1, loads1, label2, loads2 } = resolveBranchPair(state);
  const dM = { ML: loads1.ML - loads2.ML, MC: loads1.MC - loads2.MC, MT: loads1.MT - loads2.MT };
  const ptsOf = (r, key) => (r.hotSpotCases ? r.hotSpotCases[key] : r.cases[key].points);
  const basePts = ptsOf(shown, 'ML');
  const counts = list.map((r) => r.mesh.unknowns);

  const rows = basePts.map((pt, i) => {
    const tensorsByMesh = list.map((r) => {
      const sum = (field) => Object.keys(dM).reduce((s, n) => s + dM[n] * ptsOf(r, n)[i][field], 0);
      return pointToTensor({ totalLongitudinal: sum('totalLongitudinal'), circumferential: sum('circumferential'), shear: sum('shear') }, pt.location);
    });
    const g = shown.geometry;
    const tEff = pt.place === 'PAD_EDGE' ? g.T : (g.pad ? g.Tpad : g.T);
    const placeWord = pt.place === 'PAD_EDGE' ? 'Pad edge' : 'Weld toe';
    const axWord = NOZZLE_LOC_NAMES[pt.location[0]] ?? '';
    const sfWord = pt.location.endsWith('u') ? 'outside' : 'inside';
    return evaluateRowAcrossMeshes({
      key: `branch-${pt.place}:${pt.location}`,
      label: `${pt.location} (${placeWord}, ${sfWord})`,
      locationNote: `${placeWord}, ${axWord}`,
      surface: sfWord,
      effectiveThicknessMm: tEff,
      tensorsByMesh,
      shownIndex,
      meshCounts: counts,
      state,
    });
  });

  return {
    model: 'branch',
    title: 'Branch connection',
    statePair: { label1, loads1, label2, loads2 },
    meshesCount: list.length,
    basis: buildBasis(),
    rows,
    summary: summarizeRows(rows),
  };
}

function sameGeometry(g1, g2) {
  if (!g1 || !g2) return false;
  const near = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) <= 1e-6;
  return near(g1.meanRadius, g2.meanRadius)
    && near(g1.thickness, g2.thickness)
    && near(g1.attachmentRadius, g2.attachmentRadius)
    && near(g1.halfWidth, g2.halfWidth)
    && near(g1.halfLength, g2.halfLength);
}

/**
 * IIW hot-spot fatigue evaluation for WRC Nozzle and Lug shell FE results.
 * `result2` is optional (pass `null` for a zero shut-down State 2).
 */
export function evaluateNozzleFatigue({ result1, result2 = null, state, state2Pending = false, label1 = 'Active case', label2 = 'Zero (shut-down)' }) {
  const rect = Boolean(result1?.rectangular);
  const title = rect ? 'Lug (rectangular attachment)' : 'Nozzle';
  if (result2 && (rect !== Boolean(result2.rectangular) || !sameGeometry(result1.geometry, result2.geometry))) {
    return {
      model: rect ? 'lug' : 'nozzle',
      title,
      statePair: { label1, label2 },
      error: 'Geometry changed between State 1 and State 2. Re-solve on the current geometry.',
      meshesCount: result1.hotSpotStudy ? 3 : 1,
      basis: buildBasis(),
      rows: [],
      summary: summarizeRows([]),
    };
  }
  if (state2Pending) {
    return {
      model: rect ? 'lug' : 'nozzle',
      title,
      statePair: { label1, label2 },
      state2Required: true,
      meshesCount: result1.hotSpotStudy ? 3 : 1,
      basis: buildBasis(),
      rows: [],
      summary: summarizeRows([]),
    };
  }

  const zeroList = result1.hotSpots.map((h) => ({ ...h, readable: true, perp: 0, para: 0, shear: 0 }));
  const threeBoth = Boolean(result1.hotSpotStudy && (!result2 || result2.hotSpotStudy));
  const m1Meshes = threeBoth ? result1.hotSpotStudy.meshes : [result1.hotSpots];
  const m2Meshes = !result2
    ? m1Meshes.map(() => zeroList)
    : threeBoth
      ? result2.hotSpotStudy.meshes
      : [result2.hotSpots];
  const counts = threeBoth ? result1.hotSpotStudy.dofs : [result1.mesh.dofs];
  const shownIndex = threeBoth ? 1 : 0;
  const tEff = result1.geometry.thickness;

  const rows = m1Meshes[shownIndex].map((spot, i) => {
    const unreadable = m1Meshes.find((m) => !m[i]?.readable)?.[i]?.reason
      || m2Meshes.find((m) => !m[i]?.readable)?.[i]?.reason
      || null;
    const tensorsByMesh = unreadable
      ? []
      : m1Meshes.map((m, mi) => stressRangeTensor(m[i], m2Meshes[mi][i]));
    const sfWord = spot.surface === 'outside' ? 'outside' : 'inside';
    const axWord = NOZZLE_LOC_NAMES[spot.location[0]] ?? spot.axis;
    return evaluateRowAcrossMeshes({
      key: `${rect ? 'lug' : 'nozzle'}:${spot.location}`,
      label: `${spot.location} (${sfWord})`,
      locationNote: `${axWord}, ${spot.axis === 'along' ? 'longitudinal axis' : 'circumferential axis'}`,
      surface: sfWord,
      effectiveThicknessMm: tEff,
      tensorsByMesh,
      shownIndex,
      meshCounts: counts,
      state,
      unreadableReason: unreadable,
    });
  });

  return {
    model: rect ? 'lug' : 'nozzle',
    title,
    statePair: { label1, label2 },
    meshesCount: m1Meshes.length,
    basis: buildBasis(),
    rows,
    summary: summarizeRows(rows),
  };
}
