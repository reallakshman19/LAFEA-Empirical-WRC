/**
 * DOM controller for the IIW structural hot-spot fatigue screen across Pipe shoe, Trunnion,
 * Branch, Nozzle and Lug tabs. Keeps input focus intact across live re-computations.
 */
import './fatigue.css';
import { defaultFatigueState, normalizeFatigueState } from './fatigue-state.js';
import { fatigueControlsHtml, fatigueOutputHtml, fatigueSectionHtml } from './fatigue-view.js';

/**
 * Mounts an interactive fatigue controller bound to one FE slot.
 * Caller supplies `evaluate(fatigueState, ctx)` and optional `onSolveState2(fatigueState, ctx)`.
 */
export function createFatiguePanel(kind, { evaluate, onSolveState2 } = {}) {
  let state = defaultFatigueState(kind);
  let lastCtx = {};
  let boundHost = null;
  let schemaKey = null;

  const getSchemaKey = (s, ctx) => JSON.stringify([
    kind,
    s.state1Mode,
    s.state2Mode,
    (ctx.shoeCases ?? []).map((c) => c.name),
    (ctx.wrcCases ?? []).map((c) => c.name),
    ctx.units?.force,
    ctx.units?.moment,
    Boolean(ctx.state2Solving),
    ctx.state2Status ?? '',
  ]);

  function updateOutput(host) {
    const out = host.querySelector('[data-role="fatigue-output"]');
    if (!out) return;
    const evaluation = evaluate(state, lastCtx);
    out.innerHTML = fatigueOutputHtml(evaluation, { judging: lastCtx.judging });
  }

  function bindHost(host) {
    if (boundHost === host) return;
    boundHost = host;
    host.addEventListener('change', (event) => {
      const el = event.target;
      if (el.matches('[data-ftg]')) {
        const key = el.dataset.ftg;
        state = normalizeFatigueState({ ...state, [key]: key === 'amplitude' ? el.value : Number(el.value) }, kind, lastCtx);
        updateOutput(host);
        return;
      }
      if (el.matches('[data-ftg-fat]')) {
        const spot = el.dataset.ftgFat;
        state = normalizeFatigueState({ ...state, fatBySpot: { ...state.fatBySpot, [spot]: Number(el.value) } }, kind, lastCtx);
        updateOutput(host);
        host.querySelector(`[data-ftg-fat="${CSS.escape(spot)}"]`)?.focus();
        return;
      }
      if (el.matches('[data-ftg-mode]')) {
        const which = el.dataset.ftgMode;
        const val = el.value;
        const patch = {};
        if (val.startsWith('CASE:')) {
          patch[`state${which}Mode`] = 'CASE';
          patch[`case${which}Idx`] = Number(val.slice(5));
        } else {
          patch[`state${which}Mode`] = val;
        }
        state = normalizeFatigueState({ ...state, ...patch }, kind, lastCtx);
        render(host, lastCtx);
      }
    });
    host.addEventListener('input', (event) => {
      const el = event.target;
      if (el.value === '') return;
      if (el.matches('[data-ftg]')) {
        const key = el.dataset.ftg;
        if (key === 'amplitude') return;
        const num = Number(el.value);
        if (!Number.isFinite(num)) return;
        state = normalizeFatigueState({ ...state, [key]: num }, kind, lastCtx);
        updateOutput(host);
        return;
      }
      if (el.matches('[data-ftg-load]')) {
        const [group, field] = el.dataset.ftgLoad.split(':');
        const prop = `state${group}Custom`;
        const num = Number(el.value);
        if (!Number.isFinite(num)) return;
        state = normalizeFatigueState({ ...state, [prop]: { ...state[prop], [field]: num } }, kind, lastCtx);
        updateOutput(host);
      }
    });
    host.addEventListener('click', (event) => {
      const act = event.target.closest('[data-act]')?.dataset.act;
      if (act === 'solveState2Fe' && onSolveState2) onSolveState2(state, lastCtx);
    });
  }

  function render(host, ctx = {}) {
    if (!host) return;
    lastCtx = ctx;
    if (!ctx.hasResults) {
      schemaKey = null;
      host.innerHTML = '';
      return;
    }
    bindHost(host);
    state = normalizeFatigueState(state, kind, ctx);
    const nextSchema = getSchemaKey(state, ctx);
    const evaluation = evaluate(state, ctx);
    const existing = host.querySelector('[data-role="fatigue-screen"]');
    if (!existing) {
      host.innerHTML = fatigueSectionHtml(kind, state, evaluation, ctx);
      schemaKey = nextSchema;
      return;
    }
    if (nextSchema !== schemaKey) {
      const controlsSlot = existing.querySelector('[data-role="fatigue-controls"]');
      if (controlsSlot) controlsSlot.outerHTML = fatigueControlsHtml(kind, state, ctx);
      schemaKey = nextSchema;
    }
    const out = existing.querySelector('[data-role="fatigue-output"]');
    if (out) out.innerHTML = fatigueOutputHtml(evaluation, ctx);
  }

  return {
    render,
    getState: () => structuredClone(state),
    setState(next) {
      state = normalizeFatigueState(next, kind, lastCtx);
      if (boundHost && lastCtx.hasResults) render(boundHost, lastCtx);
    },
    reset(ctx = lastCtx) {
      state = defaultFatigueState(kind, ctx);
      schemaKey = null;
      if (boundHost && lastCtx.hasResults) render(boundHost, lastCtx);
    },
  };
}
