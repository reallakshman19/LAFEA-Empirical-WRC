/**
 * Pure state defaults, normalization, and 2-state load-pair resolvers for the IIW fatigue screen
 * across all 5 shell-FE models (shoe, trunnion, branch, nozzle, lug). No DOM.
 */
import { IIW_AMPLITUDE_MODES, IIW_SN_CONSTANTS } from '../../core/fatigue/index.js';

export const DEFAULT_LOAD_MAPS = Object.freeze({
  shoe: Object.freeze({ W: 0, WL: 0, WC: 0 }),
  trunnion: Object.freeze({ FA: 0, FL: 0, FC: 0, ML: 0, MC: 0, MT: 0 }),
  branch: Object.freeze({ ML: 1, MC: 0, MT: 0 }),
  branchZero: Object.freeze({ ML: 0, MC: 0, MT: 0 }),
  nozzle: Object.freeze({ P: 0, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 }),
});

const numOr = (v, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const pickLoadMap = (raw, keys, fallback) => Object.fromEntries(
  keys.map((k) => [k, numOr(raw?.[k], fallback[k] ?? 0)]),
);

function normalizeFatBySpot(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const n = Number(v);
    if (n === 90 || n === 100) out[k] = n;
  }
  return out;
}

/** Create default fatigue UI state for a model kind (`shoe` | `trunnion` | `branch` | `nozzle`). */
export function defaultFatigueState(kind, context = {}) {
  const cases = context.shoeCases ?? [];
  const base = {
    amplitude: 'CONSTANT',
    gammaM: IIW_SN_CONSTANTS.defaultSafetyFactor,
    designCycles: 1e5,
    thicknessExponent: IIW_SN_CONSTANTS.defaultExponent,
    defaultFat: 100,
    fatBySpot: {},
  };
  if (kind === 'shoe') {
    const hasTwo = cases.length > 1;
    const c0 = cases[0] ?? DEFAULT_LOAD_MAPS.shoe;
    const c1 = cases[1] ?? DEFAULT_LOAD_MAPS.shoe;
    return {
      ...base,
      state1Mode: 'CASE',
      case1Idx: 0,
      state1Custom: pickLoadMap(c0, ['W', 'WL', 'WC'], DEFAULT_LOAD_MAPS.shoe),
      state2Mode: hasTwo ? 'CASE' : 'ZERO',
      case2Idx: hasTwo ? 1 : 0,
      state2Custom: pickLoadMap(c1, ['W', 'WL', 'WC'], DEFAULT_LOAD_MAPS.shoe),
    };
  }
  if (kind === 'trunnion') {
    const loads = context.trunnionLoads ?? DEFAULT_LOAD_MAPS.trunnion;
    return {
      ...base,
      state1Mode: 'TAB',
      state1Custom: pickLoadMap(loads, ['FA', 'FL', 'FC', 'ML', 'MC', 'MT'], DEFAULT_LOAD_MAPS.trunnion),
      state2Mode: 'ZERO',
      state2Custom: { ...DEFAULT_LOAD_MAPS.trunnion },
    };
  }
  if (kind === 'branch') {
    return {
      ...base,
      state1Mode: 'CUSTOM',
      state1Custom: { ...DEFAULT_LOAD_MAPS.branch },
      state2Mode: 'ZERO',
      state2Custom: { ...DEFAULT_LOAD_MAPS.branchZero },
    };
  }
  return {
    ...base,
    state1Mode: 'ACTIVE',
    case1Idx: context.activeCase ?? 0,
    state2Mode: 'ZERO',
    case2Idx: (context.wrcCases?.length ?? 0) > 1 ? ((context.activeCase ?? 0) === 0 ? 1 : 0) : 0,
    state2Custom: { ...DEFAULT_LOAD_MAPS.nozzle },
  };
}

/** Normalize arbitrary partial fatigue state safely against valid bounds. */
export function normalizeFatigueState(raw, kind, context = {}) {
  const def = defaultFatigueState(kind, context);
  const src = raw && typeof raw === 'object' ? raw : {};
  const amplitude = IIW_AMPLITUDE_MODES[src.amplitude] ? src.amplitude : def.amplitude;
  const gammaRaw = Number(src.gammaM);
  const gammaM = Number.isFinite(gammaRaw) && gammaRaw > 0 ? gammaRaw : def.gammaM;
  const cyclesRaw = Number(src.designCycles);
  const designCycles = Number.isFinite(cyclesRaw) && cyclesRaw >= 0 ? cyclesRaw : def.designCycles;
  const expRaw = Number(src.thicknessExponent);
  const thicknessExponent = [0.1, 0.2, 0.3].includes(expRaw) ? expRaw : def.thicknessExponent;
  const defaultFat = Number(src.defaultFat) === 90 ? 90 : 100;
  const fatBySpot = normalizeFatBySpot(src.fatBySpot);

  if (kind === 'shoe') {
    const maxIdx = Math.max(0, (context.shoeCases?.length ?? 1) - 1);
    const clampIdx = (v, fb) => Math.max(0, Math.min(maxIdx, Math.trunc(numOr(v, fb))));
    return {
      amplitude,
      gammaM,
      designCycles,
      thicknessExponent,
      defaultFat,
      fatBySpot,
      state1Mode: src.state1Mode === 'CUSTOM' ? 'CUSTOM' : 'CASE',
      case1Idx: clampIdx(src.case1Idx, def.case1Idx),
      state1Custom: pickLoadMap(src.state1Custom, ['W', 'WL', 'WC'], def.state1Custom),
      state2Mode: ['ZERO', 'CASE', 'CUSTOM'].includes(src.state2Mode) ? src.state2Mode : def.state2Mode,
      case2Idx: clampIdx(src.case2Idx, def.case2Idx),
      state2Custom: pickLoadMap(src.state2Custom, ['W', 'WL', 'WC'], def.state2Custom),
    };
  }
  if (kind === 'trunnion') {
    const keys = ['FA', 'FL', 'FC', 'ML', 'MC', 'MT'];
    return {
      amplitude,
      gammaM,
      designCycles,
      thicknessExponent,
      defaultFat,
      fatBySpot,
      state1Mode: src.state1Mode === 'CUSTOM' ? 'CUSTOM' : 'TAB',
      state1Custom: pickLoadMap(src.state1Custom, keys, def.state1Custom),
      state2Mode: src.state2Mode === 'CUSTOM' ? 'CUSTOM' : 'ZERO',
      state2Custom: pickLoadMap(src.state2Custom, keys, def.state2Custom),
    };
  }
  if (kind === 'branch') {
    const keys = ['ML', 'MC', 'MT'];
    return {
      amplitude,
      gammaM,
      designCycles,
      thicknessExponent,
      defaultFat,
      fatBySpot,
      state1Mode: 'CUSTOM',
      state1Custom: pickLoadMap(src.state1Custom, keys, def.state1Custom),
      state2Mode: src.state2Mode === 'CUSTOM' ? 'CUSTOM' : 'ZERO',
      state2Custom: pickLoadMap(src.state2Custom, keys, def.state2Custom),
    };
  }
  const wrcMax = Math.max(0, (context.wrcCases?.length ?? 1) - 1);
  const clampWrc = (v, fb) => Math.max(0, Math.min(wrcMax, Math.trunc(numOr(v, fb))));
  return {
    amplitude,
    gammaM,
    designCycles,
    thicknessExponent,
    defaultFat,
    fatBySpot,
    state1Mode: 'ACTIVE',
    case1Idx: clampWrc(context.activeCase, 0),
    state2Mode: ['ZERO', 'CASE', 'CUSTOM'].includes(src.state2Mode) ? src.state2Mode : def.state2Mode,
    case2Idx: clampWrc(src.case2Idx, def.case2Idx),
    state2Custom: pickLoadMap(src.state2Custom, ['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt'], def.state2Custom),
  };
}

/** Resolve Shoe State 1 and State 2 load objects (kN). */
export function resolveShoePair(fatigueState, shoeCases = []) {
  const toLoads = (lc) => ({ W: Number(lc?.W) || 0, WL: Number(lc?.WL) || 0, WC: Number(lc?.WC) || 0 });
  const c1 = shoeCases[fatigueState.case1Idx];
  const loads1 = fatigueState.state1Mode === 'CUSTOM' ? fatigueState.state1Custom : toLoads(c1);
  const label1 = fatigueState.state1Mode === 'CUSTOM' ? 'Custom State 1' : (c1?.name || `Case ${fatigueState.case1Idx + 1}`);
  let loads2 = DEFAULT_LOAD_MAPS.shoe;
  let label2 = 'Zero (shut-down)';
  if (fatigueState.state2Mode === 'CASE') {
    const c2 = shoeCases[fatigueState.case2Idx];
    loads2 = toLoads(c2);
    label2 = c2?.name || `Case ${fatigueState.case2Idx + 1}`;
  } else if (fatigueState.state2Mode === 'CUSTOM') {
    loads2 = fatigueState.state2Custom;
    label2 = 'Custom State 2';
  }
  return { label1, loads1, label2, loads2 };
}

/** Resolve Trunnion State 1 and State 2 load objects (N, N·m). */
export function resolveTrunnionPair(fatigueState, tabLoads = {}) {
  const toLoads = (l) => pickLoadMap(l, ['FA', 'FL', 'FC', 'ML', 'MC', 'MT'], DEFAULT_LOAD_MAPS.trunnion);
  const loads1 = fatigueState.state1Mode === 'CUSTOM' ? fatigueState.state1Custom : toLoads(tabLoads);
  const label1 = fatigueState.state1Mode === 'CUSTOM' ? 'Custom State 1' : 'Tab loads';
  const loads2 = fatigueState.state2Mode === 'CUSTOM' ? fatigueState.state2Custom : DEFAULT_LOAD_MAPS.trunnion;
  const label2 = fatigueState.state2Mode === 'CUSTOM' ? 'Custom State 2' : 'Zero (shut-down)';
  return { label1, loads1, label2, loads2 };
}

/** Resolve Branch State 1 and State 2 moment objects (kN·m). */
export function resolveBranchPair(fatigueState) {
  return {
    label1: 'State 1 moments',
    loads1: fatigueState.state1Custom,
    label2: fatigueState.state2Mode === 'CUSTOM' ? 'Custom State 2' : 'Zero (shut-down)',
    loads2: fatigueState.state2Mode === 'CUSTOM' ? fatigueState.state2Custom : DEFAULT_LOAD_MAPS.branchZero,
  };
}
