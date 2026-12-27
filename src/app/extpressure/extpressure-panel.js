/**
 * The Pipe external pressure tab (Empirical view): a plain pipe between rings that hold it round, under external
 * pressure. docs/EXTERNAL-PRESSURE.md.
 *
 *  - Inputs, each with where its value came from: the engineering database (src/data) for the pipe size and schedule
 *    chosen, the example, or typed; an override and a blank are marked. The header, the input card and the sketch panel
 *    are the shared page kit (src/app/ui-kit). The record (extpressure-record.js) loads when it is asked for.
 *  - Classical theory (extpressure-theory.js), shown at once: Bresse's long tube and Donnell's equation with its
 *    number of lobes. Theory, not a code check.
 *  - The ASME VIII-1 UG-28 code check by the chart method (ug28-case.js, docs/UG28-EXTERNAL-PRESSURE.md): factor A
 *    from Table G, factor B from a material table in hand (HA-5) or typed, the allowable pressure Pa against P.
 *    Empirical: it never reads the FE, and the FE never reads it.
 *  - A stayed flat plate code check with its own inputs (stayed-plate-case.js, UG-47; docs/EXTERNAL-PRESSURE-MORE.md),
 *    and a cone-to-cylinder junction check (cone-junction-case.js, Appendix 1-8; the same doc, part 2).
 *    Empirical, apart from the pipe above and the FE.
 *  - The shell FE (extpressure-fe.js), run on request in a Web Worker, a coarse mesh then a finer one: a linear
 *    buckling analysis giving the elastic buckling pressure, the lobes round the pipe and the half-waves along it,
 *    beside the theory. The FE changes no theory number.
 * The case is kept in this browser. Lengths mm, pressure and stresses MPa.
 */
import '../shoe/shoe.css';
import '../convergence/convergence.css';
import { FE_LEVELS, SHOWN_MESHES, convergenceHtml, judgedOf, shownResults } from '../convergence/convergence-view.js';
import { verdictCell } from '../convergence/verdict-chip.js';
import { feOverLimitHtml } from '../convergence/fe-over-limit.js';
import { extPressureConvergence } from '../convergence/extpressure-series.js';
import { EXT_PRESSURE_CASE_KEY } from './extpressure-lazy.js';
import { DEFAULT_EXT_PRESSURE_CASE, cardFields, extPressureScheduleOptions, feExtPressureInput, normalizeExtPressureCase, runExtPressureCase, withExtPressureInput } from './extpressure-case.js';
import { EXT_PRESSURE_FIELDS } from './extpressure-fields.js';
import { EXT_PRESSURE_FE_LIMITS } from './extpressure-fe.js';
import { UG28_FIELDS, UG28_LIMIT_NOTES, runUg28Case, usesTypedB } from './ug28-case.js';
import { STAYS_FIELDS, STAYS_LIMITS, runStayedPlate } from './stayed-plate-case.js';
import { CONE_FIELDS, CONE_LIMITS, runConeJunction } from './cone-junction-case.js';
import { AS_TYPED, metresWarnings } from './metres-check.js';
import { extPressureSketchSvg } from './extpressure-sketch.js';
import { esc } from '../ui-kit/fields.js';
import { fillControls, groupHtml, inputStatus, readControl, runNeedsHtml, setOptions, showFieldStates, showRunNeeds } from '../ui-kit/field-view.js';
import { headerHtml, inputCardHtml, openRecord, recordFileName, showInputStatus, showHtml, sketchPanelHtml } from '../ui-kit/page.js';
import { UNDO_ACTIONS, mountUndo, typedIn } from '../ui-kit/undo.js';

export const THEORY_LIMITS = Object.freeze([
  'Both are for a perfect round pipe, elastic: the pressure at which it buckles, not the pressure it can carry. Real pipes are out of round and collapse lower; a code\'s rules (UG-28 and its charts) allow for that, and are not applied here.',
  'Bresse: a long tube, buckling into two lobes, the rings too far apart to help. It is the lower limit as the rings move apart.',
  'Donnell\'s equation: the ends simply supported (held round, free to turn), one half-wave along the pipe, a membrane stress before buckling. It reads about 1/n² high, so it is good for many lobes and a third high for two (Batdorf, NACA TN 1341, 1947).',
  'With "closed ends" the end thrust p·π·Rm² is carried along the pipe (hydrostatic pressure); without it, pressure on the wall only (lateral).',
]);

const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—');
const f3 = (v) => (Number.isFinite(v) ? v.toFixed(3) : '—');
const f4 = (v) => (Number.isFinite(v) ? v.toFixed(4) : '—');
const sci = (v) => (Number.isFinite(v) ? v.toExponential(3) : '—');
const store = {
  get() { try { const v = globalThis.localStorage?.getItem(EXT_PRESSURE_CASE_KEY); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(value) { try { globalThis.localStorage?.setItem(EXT_PRESSURE_CASE_KEY, JSON.stringify(value)); } catch { /* storage optional */ } },
};

const CONTROLS = Object.freeze({ prefix: 'extpressure', attr: 'data-ep' });

/** The lengths of one part ('pipe', 'head', 'stays', 'cone') that look typed in metres; `results` when the part shows any. */
const metresHtml = (part, warnings, results) => (warnings.length ? `<div class="shoe__verdict shoe__verdict--bad" data-role="extpressure-${part}-metres"><strong>${warnings.map(esc).join('<br>')}</strong>${results ? ` ${AS_TYPED}` : ''}</div>` : '');

/** The buckled ring, drawn from the FE's one lobe repeated round the pipe (movement exaggerated). SVG. */
export function modeSvg(result) {
  const n = result.modelLobes;
  const ring = result.mode.ring;
  const k = ring.length;
  const top = Math.max(...ring.map(Math.abs)) || 1;
  const size = 220; const c = size / 2; const r0 = 80; const amp = 18;
  const pts = [];
  for (let lobe = 0; lobe < n; lobe += 1) {
    for (let i = 0; i < k; i += 1) {
      const th = (2 * Math.PI * (lobe * k + i)) / (n * k);
      const r = r0 + (amp * ring[i]) / top;
      pts.push(`${(c + r * Math.sin(th)).toFixed(1)},${(c - r * Math.cos(th)).toFixed(1)}`);
    }
  }
  return `<svg data-role="extpressure-mode" viewBox="0 0 ${size} ${size}" width="100%" style="max-width:${size}px" role="img" aria-label="Buckled shape round the pipe, ${result.lobes} lobes">
    <circle cx="${c}" cy="${c}" r="${r0}" fill="none" stroke="currentColor" stroke-opacity="0.3" stroke-dasharray="3 3"/>
    <polygon points="${pts.join(' ')}" fill="none" stroke="#2563eb" stroke-width="2"/>
    </svg>
    <p class="wrc__help">The buckled shape round the pipe where it moves most (movement exaggerated; dashed: the round pipe).</p>`;
}

/** Mounts the tab in `host`. Returns { getCase, setCase, getResult, destroy }. */
export function mountExtPressureCalculator(host, { worker: makeWorker } = {}) {
  const startWorker = makeWorker ?? (() => new Worker(new URL('./extpressure-worker.js', import.meta.url), { type: 'module' }));
  host.classList.add('wrc', 'kit', 'extpressure');
  host.innerHTML = `
    ${headerHtml({
    title: 'Pipe under external pressure (buckling)',
    basis: 'Classical theory, ASME VIII-1 UG-28, linear buckling by shell FE. Lengths mm, pressures MPa.',
    actions: [...UNDO_ACTIONS, { act: 'printRecord', label: 'Print record' }, { act: 'downloadRecord', label: 'Download record' }, { act: 'reset', label: 'Start again from the example' }],
  })}
    <div class="wrc__body">
      ${inputCardHtml({ label: 'External pressure inputs', body: [
    '<label class="wrc__title">Title <input data-ep="title" type="text" maxlength="120"></label>',
    groupHtml('Pipe', EXT_PRESSURE_FIELDS.pipe, CONTROLS),
    groupHtml('Rings and ends', EXT_PRESSURE_FIELDS.rings, CONTROLS, { after: '<label class="wrc__helptoggle"><input type="checkbox" data-ep="rings.endLoad"> Closed ends: the end thrust is carried along the pipe (hydrostatic)</label>' }),
    groupHtml('Material', EXT_PRESSURE_FIELDS.material, CONTROLS),
    groupHtml('UG-28 code check', UG28_FIELDS, CONTROLS),
  ].join('') })}
      <div class="kit__main">
      ${sketchPanelHtml({ caption: 'With the case\'s own dimensions; not to scale' })}
      <div class="wrc__results" aria-live="polite">
        <div data-slot="summary"></div>
        <div data-slot="size-warning"></div>
        <div data-slot="fe-over"></div>
        <h2 class="wrc__h3">Classical theory (not FE)</h2>
        <div data-slot="theory"></div>
        <details class="wrc__limits" open><summary>Limits of the theory</summary><ol data-role="theory-limits">${THEORY_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">ASME VIII-1 UG-28 code check (chart method; not the theory, not the FE)</h2>
        <div data-slot="ug28"></div>
        <details class="wrc__limits"><summary>Limits and sources of the UG-28 check</summary><ol data-role="ug28-limits">${UG28_LIMIT_NOTES.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">Stayed plate code check (its own inputs; not the pipe above, not the FE)</h2>
        <details class="wrc__group" data-role="stayed-plate"><summary>ASME VIII-1 UG-47 stayed flat plate</summary>
          <div class="wrc__inputs" role="group" aria-label="Stayed plate inputs">${groupHtml('Stayed flat plate (UG-47, UG-50)', STAYS_FIELDS, CONTROLS)}</div>
          <div data-slot="stays"></div>
          <details class="wrc__limits"><summary>Limits and sources of this check</summary><ol data-role="stays-limits">${STAYS_LIMITS.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></details>
        </details>
        <h2 class="wrc__h3">Cone-to-cylinder junction code check (its own inputs; not the pipe above, not the FE)</h2>
        <details class="wrc__group" data-role="cone-junction"><summary>ASME VIII-1 Appendix 1-8, external pressure: area and line of support at both ends</summary>
          <div class="wrc__inputs" role="group" aria-label="Cone junction inputs">
            ${groupHtml('Cone and pressure', CONE_FIELDS.common, CONTROLS)}
            ${groupHtml('Large end', CONE_FIELDS.large, CONTROLS)}
            ${groupHtml('Small end', CONE_FIELDS.small, CONTROLS)}
          </div>
          <div data-slot="cone"></div>
          <details class="wrc__limits"><summary>Limits and sources of this check</summary><ol data-role="cone-limits">${CONE_LIMITS.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></details>
        </details>
        <h2 class="wrc__h3">Linear buckling by shell FE</h2>
        <p class="wrc__help">The pipe between the rings as thin shells, each ring holding it round, under a uniform external pressure that stays normal to the wall. First the stress before buckling, then the pressure at which the stiffness is lost (a linear buckling analysis). One lobe is modelled and repeated round the pipe; the number of lobes is searched for the lowest pressure. The theory above is not changed by it.</p>
        <div class="shoe__actions">
          <button type="button" data-act="feRun">Run the shell FE</button>
          <button type="button" data-act="feStop" hidden>Stop</button>
          <label><input type="checkbox" data-fe="finer" checked> Then two finer meshes, to judge whether each number has converged</label>
        </div>
        ${runNeedsHtml('extpressure-fe-needs')}
        <div data-role="extpressure-fe-status" aria-live="polite"></div>
        <div data-role="extpressure-fe-stale" hidden><p class="wrc__help"><strong>The inputs have changed since this run.</strong> Run it again.</p></div>
        <div data-slot="fe-results"></div>
        <details class="wrc__limits"><summary>Limits of the shell FE</summary><ol data-role="fe-limits">${EXT_PRESSURE_FE_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
      </div>
      </div>
    </div>`;
  const $ = (sel) => host.querySelector(sel);
  let state = normalizeExtPressureCase(store.get() ?? DEFAULT_EXT_PRESSURE_CASE);
  let result = null;
  let undo = null;
  let run = null;
  let tick = null;

  function fill() {
    for (const [path, options] of Object.entries(extPressureScheduleOptions(state))) setOptions(host, CONTROLS.attr, path, options);
    fillControls(host, CONTROLS.attr, state);
  }

  function render() {
    result = runExtPressureCase(state);
    const { states, missing } = result;
    showFieldStates(host, states);
    for (const path of ['ug28.B', 'ug28.headB']) $(`[data-field="${path}"]`).hidden = !usesTypedB(state);
    showInputStatus(host, inputStatus(missing, Object.fromEntries(cardFields(state).map(([path]) => [path, states[path]]))));
    $('[data-slot="sketch"]').innerHTML = extPressureSketchSvg(state);
    showHtml($('[data-slot="size-warning"]'), (result.warning ? `<div class="shoe__verdict shoe__verdict--bad" data-role="extpressure-size-warning"><strong>${esc(result.warning)}</strong></div>` : '') + metresHtml('pipe', metresWarnings(state).pipe, result.ok));
    renderUg28();
    renderStayedPlate();
    renderCone();
    if (!result.ok) {
      $('[data-slot="summary"]').innerHTML = `<div class="shoe__verdict shoe__verdict--bad" data-role="extpressure-summary">Not calculated: ${result.problems.map(esc).join(' ')}</div>`;
      $('[data-slot="theory"]').innerHTML = '';
    } else {
      const { spec, bresse, donnell } = result;
      $('[data-slot="summary"]').innerHTML = `<div class="shoe__verdict" data-role="extpressure-summary">Classical theory puts the elastic buckling pressure at <strong>${f3(donnell.p)} MPa</strong> (Donnell, ${donnell.n} lobes); a long tube buckles at ${f3(bresse)} MPa (Bresse). ${donnell.n < 4 ? ' Donnell\'s equation is rough for so few lobes (see its limits).' : ''} Run the shell FE for its own value. This is the pressure a perfect pipe buckles at, not an allowable: the UG-28 allowable is below.</div>`;
      $('[data-slot="theory"]').innerHTML = `
        <table class="wrc__table" data-role="theory-table"><thead><tr><th>Method</th><th>Buckling pressure</th><th>Lobes n</th></tr></thead><tbody>
        <tr><td>Donnell's equation, simply supported, one half-wave along</td><td>${f3(donnell.p)} MPa</td><td>${donnell.n}</td></tr>
        <tr><td>Bresse, long tube: 3D/Rm³</td><td>${f3(bresse)} MPa</td><td>2</td></tr>
        </tbody></table>
        <p class="wrc__help">Wall used t = ${f3(spec.t)} mm (nominal less mill tolerance and corrosion); mean radius Rm = ${f2(spec.Rm)} mm; L/Rm ${f2(spec.L / spec.Rm)}, Rm/t ${f2(spec.Rm / spec.t)}. D = E·t³/12(1 − ν²).${spec.endLoad ? ' With the end thrust (hydrostatic).' : ' Pressure on the wall only (lateral).'}</p>`;
    }
    renderFe();
  }

  function ug28Row(label, value) { return `<tr><td>${esc(label)}</td><td>${value}</td></tr>`; }

  function ug28Block(part, what, P) {
    if (part.error) return `<p class="shoe__verdict shoe__verdict--bad" data-role="ug28-${what}-error">${esc(part.error)}</p>`;
    const geo = what === 'shell'
      ? ug28Row('Do/t', f2(part.doT)) + ug28Row('L/Do (used)', `${f3(part.lOverDo)}${part.lOverDoUsed !== undefined && Math.abs(part.lOverDoUsed - part.lOverDo) > 1e-12 ? ` (${f3(part.lOverDoUsed)} used)` : ''}`)
      : ug28Row('Ro/t', f2(part.roT));
    const aRow = ug28Row('Factor A', `${sci(part.A)}${part.source ? ` (${esc(part.source)})` : what === 'head' ? ' (0.125 / (Ro/t))' : ''}`);
    const warnings = (part.notes ?? []).filter((n) => n.startsWith('Warning'));
    const otherNotes = (part.notes ?? []).filter((n) => !n.startsWith('Warning'));
    const warn = warnings.length ? `<p class="shoe__verdict shoe__verdict--bad" data-role="ug28-${what}-warning">${warnings.map(esc).join(' ')}</p>` : '';
    if (part.needsB) {
      return `${warn}<table class="wrc__table" data-role="ug28-${what}-table"><tbody>${geo}${aRow}</tbody></table>
        <p class="wrc__help" data-role="ug28-${what}-needs-b"><strong>Factor B is needed:</strong> read it off your material's chart at A = ${sci(part.A)} and type it in, or pick a material table in hand. Only if A is left of your material's line does the elastic rule apply: Pa = ${f4(part.elasticPa)} MPa (${what === 'shell' ? '2AE / 3(Do/t)' : '0.0625E / (Ro/t)²'}, E as typed).</p>`;
    }
    const ok = Number.isFinite(P) && P > 0 ? part.Pa >= P : null;
    const bRow = part.elastic
      ? ug28Row('Factor B', `left of the material line: the elastic rule, E = ${Math.round(part.E).toLocaleString('en')} MPa`)
      : ug28Row('Factor B', `${f2(part.B)} MPa`);
    return `${warn}<table class="wrc__table" data-role="ug28-${what}-table"><tbody>${geo}${aRow}${bRow}
      ${ug28Row('Allowable external pressure Pa', `<strong>${f4(part.Pa)} MPa</strong>`)}
      ${Number.isFinite(P) && P > 0 ? ug28Row('Design external pressure P', `${f4(P)} MPa`) : ''}
      </tbody></table>
      ${ok === null ? '' : `<p class="shoe__verdict${ok ? '' : ' shoe__verdict--bad'}" data-role="ug28-${what}-verdict">${what === 'shell' ? 'Pipe' : 'Head or sphere'}: Pa ${f4(part.Pa)} MPa ${ok ? 'is at least' : 'is below'} P ${f4(P)} MPa (Pa/P ${f2(part.Pa / P)}): ${ok ? 'acceptable by UG-28' : 'not acceptable by UG-28'}.</p>`}
      ${otherNotes.length ? `<p class="wrc__help">${otherNotes.map(esc).join(' ')}</p>` : ''}`;
  }

  function renderUg28() {
    const slot = $('[data-slot="ug28"]');
    const u = runUg28Case(state);
    if (!u.ok) { slot.innerHTML = `<p class="wrc__help" data-role="ug28-problems">Not checked: ${u.problems.map(esc).join(' ')}</p>`; return; }
    slot.innerHTML = `<h3 class="wrc__h3">The pipe between the rings (UG-28(c)(1))</h3>${ug28Block(u.shell, 'shell', u.P)}
      ${u.head ? `<h3 class="wrc__h3">The head or sphere (UG-28(d), UG-33)</h3>${u.headWarning ? `<div class="shoe__verdict shoe__verdict--bad" data-role="extpressure-head-size-warning"><strong>${esc(u.headWarning)}</strong></div>` : ''}${metresHtml('head', metresWarnings(state).head, !u.head.error)}${ug28Block(u.head, 'head', u.P)}` : ''}`;
  }

  function verdict(role, ok, text) {
    return ok === null ? '' : `<p class="shoe__verdict${ok ? '' : ' shoe__verdict--bad'}" data-role="${role}">${text}</p>`;
  }

  function renderStayedPlate() {
    const s = runStayedPlate(state);
    $('[data-slot="stays"]').innerHTML = metresHtml('stays', metresWarnings(state).stays, s.ok) + (!s.ok
      ? `<p class="wrc__help" data-role="stays-problems">Not checked: ${s.problems.map(esc).join(' ')}</p>`
      : `<table class="wrc__table" data-role="stays-table"><tbody>
        ${ug28Row('Plate wall needed, p·√(P / SC)', `${f3(s.tRequired)} mm`)}
        ${ug28Row('Largest pitch for this plate, t·√(SC / P)', `${f2(s.pMax)} mm`)}
        ${ug28Row('Load on one stay, P × its area', `${Math.round(s.load).toLocaleString('en')} N`)}
        ${ug28Row('Stress in the stay', `${f2(s.stress)} MPa`)}
        </tbody></table>
        ${verdict('stays-plate-verdict', s.plateOk, `Plate: pitch ${f2(s.p)} mm ${s.plateOk ? 'is within' : 'is above'} the ${f2(s.pMax)} mm this plate allows: ${s.plateOk ? 'acceptable' : 'not acceptable'} by UG-47.`)}
        ${verdict('stays-stay-verdict', s.stayOk, `Stay: ${f2(s.stress)} MPa ${s.stayOk ? 'is within' : 'is above'} its allowable ${f2(s.Sstay)} MPa.`)}`);
  }

  function coneEnd(e, name) {
    const area = !e.needsArea && e.end === 'large'
      ? `<p class="shoe__verdict" data-role="cone-${e.end}-area-verdict">Area: Δ ${f2(e.delta)}° is at least α, so no added area is needed at the large end (Table 1-8.1 at P/(S_s·E₁) ${f4(e.ratio)}).</p>`
      : e.areaKnown
        ? verdict(`cone-${e.end}-area-verdict`, e.areaOk, `Area: available ${f2(e.Ae)} mm²${e.As > 0 ? ` plus the ring's ${f2(e.As)} mm²` : ''} ${e.areaOk ? 'is at least' : 'is below'} the ${f2(e.Ar)} mm² needed: ${e.areaOk ? 'acceptable' : 'not acceptable'} by Appendix 1-8.`)
        : `<p class="wrc__help" data-role="cone-${e.end}-area-needs">Area: ${f2(e.Ar)} mm² needed. Type the cylinder's and the cone's required walls (t, t_r) to check what is available.</p>`;
    const rows = [
      ug28Row('Q = P·R/2 + f', `${f2(e.Q)} N/mm`),
      e.end === 'large' ? ug28Row('Δ from Table 1-8.1', `${f2(e.delta)}°`) : '',
      ug28Row('Area needed', `${f2(e.Ar)} mm²`),
      ug28Row(e.end === 'large' ? 'M' : 'N (judgement, see limits)', `${f2(e.end === 'large' ? e.M : e.N)} mm`),
      ug28Row('F = P·M (or N) + f·tan α', `${f2(e.F)} N/mm`),
      ug28Row('Equivalent area A_T', `${f2(e.AT)} mm²`),
      ug28Row('Factor B = ¾·F·D / A_T', `${f3(e.B)} MPa`),
      e.stopped ? '' : ug28Row('Factor A (from the material table)', `${sci(e.A)}${e.elastic ? ' (left of the curve: 2B/E)' : ''}`),
      e.stopped ? '' : ug28Row('Required I, ring alone (A·D²·A_T / 14)', `${Math.round(e.Is).toLocaleString('en')} mm⁴`),
      e.stopped ? '' : ug28Row('Required I′, ring with shell and cone (/ 10.9)', `${Math.round(e.IsPrime).toLocaleString('en')} mm⁴`),
    ].join('');
    const stiff = e.stopped
      ? `<p class="shoe__verdict shoe__verdict--bad" data-role="cone-${e.end}-stopped">Line of support not checked: ${esc(e.stopped)}</p>`
      : `${verdict(`cone-${e.end}-ip-verdict`, e.okIp, `Line of support: available I′ ${Math.round(e.availIp).toLocaleString('en')} mm⁴ ${e.okIp ? 'is at least' : 'is below'} the ${Math.round(e.IsPrime).toLocaleString('en')} mm⁴ needed: ${e.okIp ? 'acceptable' : 'not acceptable (a ring or a larger one is needed)'}.`)}
        ${verdict(`cone-${e.end}-i-verdict`, e.okI, `Ring alone: available I ${Math.round(e.availI).toLocaleString('en')} mm⁴ ${e.okI ? 'is at least' : 'is below'} the ${Math.round(e.Is).toLocaleString('en')} mm⁴ needed.`)}
        ${e.okI === null && e.okIp === null ? `<p class="wrc__help" data-role="cone-${e.end}-needs-i">Type the available I or I′ to check the line of support.</p>` : ''}`;
    return `<h3 class="wrc__h3">${name}</h3><table class="wrc__table" data-role="cone-${e.end}-table"><tbody>${rows}</tbody></table>${area}${stiff}`;
  }

  function renderCone() {
    const r = runConeJunction(state);
    $('[data-slot="cone"]').innerHTML = metresHtml('cone', metresWarnings(state).cone, r.ok) + (!r.ok
      ? `<p class="wrc__help" data-role="cone-problems">Not checked: ${r.problems.map(esc).join(' ')}</p>`
      : coneEnd(r.large, 'Large end') + coneEnd(r.small, 'Small end'));
  }

  const feInput = () => ({ input: feExtPressureInput(state), E: Number(state.material.E), nu: Number(state.material.nu) });
  const runKey = () => JSON.stringify(feInput());
  const setStatus = (text) => { $('[data-role="extpressure-fe-status"]').innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };

  function renderFe() {
    const running = run?.status === 'running';
    $('[data-role="extpressure-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey());
    showRunNeeds($('[data-act="feRun"]'), $('[data-role="extpressure-fe-needs"]'), { running, problems: result.ok ? [] : result.problems });
    $('[data-act="feStop"]').hidden = !running;
    const out = $('[data-slot="fe-results"]');
    const showOver = (html) => showHtml($('[data-slot="fe-over"]'), html);
    if (!run) { showOver(''); setStatus(''); out.innerHTML = ''; return; }
    const secs = Math.round((Date.now() - run.started) / 1000);
    if (running) setStatus(`Solving mesh ${run.results.length + 1} of ${run.levels.length}… ${secs} s (the page stays usable).`);
    else if (run.status === 'error') setStatus(run.results.length ? `Mesh ${run.results.length + 1} could not be solved (${esc(run.error)}): the numbers below are from mesh ${Math.min(run.results.length, SHOWN_MESHES)}, and their convergence is not judged.` : `The shell FE could not run: ${esc(run.error)}`);
    else if (run.status === 'stopped') setStatus(run.results.length ? `Stopped after mesh ${run.results.length}: the numbers below are from mesh ${Math.min(run.results.length, SHOWN_MESHES)}, and their convergence is not judged.` : 'Stopped.');
    else setStatus(`Done in ${secs} s.`);
    if (!run.results.length) { showOver(''); out.innerHTML = ''; return; }
    const theory = runExtPressureCase(run.state);
    const shown = shownResults(run.results);
    const last = shown.at(-1);
    const judging = running && run.levels.length > 2;
    const study = extPressureConvergence(run.results);
    const onEach = (read) => `<td class="cv-cell">${run.results.map(read).join(', ')}<small>on each mesh</small></td>`;
    const ch = last.checks;
    if (run.key === runKey()) {
      const u = runUg28Case(state);
      showOver(feOverLimitHtml({
        role: 'extpressure', check: 'the UG-28 check', passes: u.ok && u.shell.Pa >= u.P, judging,
        findings: last.pressure < u.P ? [{ what: 'Elastic buckling pressure, below the design pressure', value: last.pressure, limit: u.P, ratio: last.pressure / u.P, under: true, unit: 'MPa', digits: 3, judged: judgedOf(study, 'pressure') }] : [],
      }));
    } else showOver('');
    out.innerHTML = `<table class="wrc__table" data-role="extpressure-fe-table"><thead><tr><th>Result</th><th>Shell FE</th><th>÷ Donnell</th><th>÷ Bresse</th><th>Convergence</th></tr></thead><tbody>
      <tr><td>Elastic buckling pressure</td><td>${f3(last.pressure)} MPa</td><td>${theory.ok ? f3(last.pressure / theory.donnell.p) : '—'}</td><td>${theory.ok ? f3(last.pressure / theory.bresse) : '—'}</td>${verdictCell(judgedOf(study, 'pressure'), { judging })}</tr>
      <tr><td>Lobes round the pipe n</td><td>${last.lobes}</td><td>${theory.ok ? theory.donnell.n : '—'}</td><td>2</td>${onEach((x) => x.lobes)}</tr>
      <tr><td>Half-waves along the pipe</td><td>${last.halfWaves}</td><td>1</td><td>—</td>${onEach((x) => x.halfWaves)}</tr>
      </tbody></table>
      <p class="wrc__help" data-role="extpressure-fe-tried">Lobes tried (pressure, MPa): ${last.tried.map((x) => `${x.lobes}: ${f3(x.pressure)}`).join('; ')}. Mesh: ${run.results.map((x) => `${x.mesh.around} lines round one lobe, ${x.mesh.along} along, ${x.mesh.unknowns.toLocaleString('en')} unknowns`).join(', then ')}.</p>
      <p class="wrc__help" data-role="extpressure-fe-checks">Checks: hoop stress before buckling at mid-length ${f2(ch.hoopStressMid * last.pressure)} MPa against p·Rm/t ${f2(ch.hoopStressTheory * last.pressure)} MPa at the buckling pressure; strain energy against work ${ch.energyError.toExponential(1)}; the mode's Rayleigh quotient against λ ${ch.rayleighError.toExponential(1)}. On the benchmarks set beforehand this FE reads 0.8 to 2.9 % above Donnell and 1.9 % above Bresse (docs/EXTERNAL-PRESSURE.md).</p>
      ${convergenceHtml(study, { judging })}
      ${modeSvg(last)}`;
  }

  function stop(status = 'stopped') {
    clearInterval(tick);
    if (run?.worker) { run.worker.terminate(); run.worker = null; }
    if (run && run.status === 'running') run.status = status;
    renderFe();
  }

  function start() {
    if (!result?.ok) { stop(); run = null; renderFe(); setStatus(`The shell FE needs: ${result.problems.map(esc).join(' ')}`); return; }
    if (run?.worker) run.worker.terminate();
    let w;
    try { w = startWorker(); } catch (error) { run = null; renderFe(); setStatus(`Could not start the background solver: ${esc(error.message)}`); return; }
    const message = feInput();
    run = { key: runKey(), state: structuredClone(state), levels: $('[data-fe="finer"]').checked ? [...FE_LEVELS] : [0], results: [], started: Date.now(), status: 'running', worker: w };
    const mine = run;
    const next = () => w.postMessage({ ...message, level: mine.levels[mine.results.length] });
    w.onmessage = (event) => {
      if (run !== mine) return;
      if (!event.data.ok) { mine.status = 'error'; mine.error = event.data.error; stop('error'); return; }
      mine.results.push(event.data.result);
      if (mine.results.length < mine.levels.length) { next(); renderFe(); return; }
      mine.status = 'done';
      stop('done');
    };
    w.onerror = (event) => { if (run !== mine) return; mine.status = 'error'; mine.error = event.message || 'the background solver failed'; stop('error'); };
    clearInterval(tick);
    tick = setInterval(() => { if (run?.status === 'running') renderFe(); }, 1000);
    next();
    renderFe();
  }

  /** Puts a case on the page and saves it. */
  function show(next) { state = next; store.set(state); fill(); render(); }
  /** The same, as a step that Undo takes back; the typing in one box (its name is the key) is one step. */
  function commit(next, key = null) { show(next); undo.record(state, key); }

  host.addEventListener('input', (event) => {
    const el = event.target.closest('[data-ep]');
    if (!el) return;
    commit(withExtPressureInput(state, el.dataset.ep, readControl(el)), typedIn(el) ? el.dataset.ep : null);
  });
  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'feRun') start();
    else if (act === 'feStop') stop();
    else if (act === 'printRecord' || act === 'downloadRecord') record(act === 'printRecord');
    else if (act === 'reset') commit(normalizeExtPressureCase(DEFAULT_EXT_PRESSURE_CASE));
  });
  function record(print) {
    const build = () => import('./extpressure-record.js').then((m) => m.buildExtPressureRecordHtml(state, { theoryLimits: THEORY_LIMITS, appVersion: typeof __BUILD_TIME__ === 'string' ? `build ${__BUILD_TIME__}` : '' }));
    openRecord(host.ownerDocument, { print, fileName: recordFileName(state.title, 'external-pressure'), build })
      .catch((error) => showInputStatus(host, { state: 'required', text: `Could not make the record: ${error?.message ?? error}` }));
  }

  fill();
  render();
  undo = mountUndo(host, { attr: CONTROLS.attr, start: state, show });
  return {
    getCase: () => structuredClone(state),
    setCase(c) { commit(normalizeExtPressureCase(c)); },
    getResult: () => result,
    destroy() { stop(); host.replaceChildren(); },
  };
}
