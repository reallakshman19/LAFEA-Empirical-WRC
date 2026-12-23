/**
 * Pure HTML rendering for the IIW structural hot-spot fatigue screen (Roadmap 3.2). No DOM.
 */
import {
  FATIGUE_VERDICTS,
  IIW_AMPLITUDE_MODES,
  IIW_DOCUMENT,
  IIW_SECTIONS,
  IIW_THICKNESS_EXPONENTS,
} from '../../core/fatigue/index.js';
import { verdictCell } from '../convergence/verdict-chip.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function fmtCycles(n) {
  if (!Number.isFinite(n)) return '∞ (CAFL cut-off)';
  if (n >= 1e5 || (n > 0 && n < 1e-2)) return n.toExponential(2).replace('+', '');
  return Math.round(n).toLocaleString('en');
}

function fmtUsage(f) {
  if (f.verdict === FATIGUE_VERDICTS.NO_VERDICT_CONVERGENCE || f.verdict === FATIGUE_VERDICTS.UNREADABLE) return '—';
  if (f.belowCutOff) return `0.000 (CAFL cut-off; limit ${f.damageLimit.toFixed(1)})`;
  return `${f.usage < 0.001 && f.usage > 0 ? f.usage.toExponential(2) : f.usage.toFixed(3)} (limit ${f.damageLimit.toFixed(1)})`;
}

function rangeMetaText(r) {
  if (!r) return '—';
  if (r.method === 'ISOTROPIC_OR_ZERO') return r.deltaSigmaMpa === 0 ? 'Zero stress range' : 'Equibiaxial';
  const ang = `${r.angleDeg >= 0 ? '+' : '−'}${Math.abs(r.angleDeg).toFixed(1)}°`;
  return r.within60 ? `θp = ${ang} (within ±60°)` : `θp = ${ang} > ±60° → |Δσ⊥|`;
}

function verdictCellHtml(row) {
  const f = row.fatigue;
  if (f.verdict === FATIGUE_VERDICTS.UNREADABLE) {
    return `<td><span class="ftg__flag" data-fatigue-verdict="UNREADABLE">Unreadable — ${esc(f.reason)}</span></td>`;
  }
  if (f.verdict === FATIGUE_VERDICTS.NO_VERDICT_CONVERGENCE) {
    // Prompt requirement: when step 1.1 flags "not converged" or "singular", emit no fatigue verdict, only that flag.
    return `<td><span class="ftg__flag" data-fatigue-verdict="NO_VERDICT_CONVERGENCE">${esc(row.convergence.word)} (step 1.1)</span></td>`;
  }
  if (f.verdict === FATIGUE_VERDICTS.PASS) {
    return `<td><span class="ftg__pass" data-fatigue-verdict="PASS">Pass${f.belowCutOff ? ' <small>(below 1e7 CAFL)</small>' : ''}</span></td>`;
  }
  return `<td><span class="ftg__assess" data-fatigue-verdict="NEEDS_DETAILED_ASSESSMENT">Needs detailed assessment</span></td>`;
}

function miniInputsHtml(stateGroup, fields, values) {
  return `<div class="ftg__mini-grid">${fields.map(([k, label]) => `
    <label>${esc(label)}<input type="number" step="any" data-ftg-load="${stateGroup}:${k}" value="${esc(values[k] ?? 0)}"></label>`).join('')}</div>`;
}

function stateSelectHtml(kind, stateNum, mode, idx, cases) {
  const options = kind === 'shoe'
    ? [
      ...cases.map((c, i) => `<option value="CASE:${i}"${mode === 'CASE' && idx === i ? ' selected' : ''}>Case: ${esc(c.name || `#${i + 1}`)}</option>`),
      ...(stateNum === 2 ? [`<option value="ZERO"${mode === 'ZERO' ? ' selected' : ''}>Zero (shut-down)</option>`] : []),
      `<option value="CUSTOM"${mode === 'CUSTOM' ? ' selected' : ''}>Custom W, WL, WC</option>`,
    ]
    : kind === 'trunnion'
      ? [
        ...(stateNum === 1 ? [`<option value="TAB"${mode === 'TAB' ? ' selected' : ''}>Tab loads</option>`] : [`<option value="ZERO"${mode === 'ZERO' ? ' selected' : ''}>Zero (shut-down)</option>`]),
        `<option value="CUSTOM"${mode === 'CUSTOM' ? ' selected' : ''}>Custom loads</option>`,
      ]
      : kind === 'nozzle'
        ? [
          ...(stateNum === 2 ? [
            `<option value="ZERO"${mode === 'ZERO' ? ' selected' : ''}>Zero (shut-down)</option>`,
            ...cases.map((c, i) => `<option value="CASE:${i}"${mode === 'CASE' && idx === i ? ' selected' : ''}>Case: ${esc(c.name || `#${i + 1}`)}</option>`),
            `<option value="CUSTOM"${mode === 'CUSTOM' ? ' selected' : ''}>Custom loads</option>`,
          ] : [`<option value="ACTIVE" selected>Active FE case</option>`]),
        ]
        : [
          ...(stateNum === 1
            ? [`<option value="CUSTOM" selected>Branch moments</option>`]
            : [`<option value="ZERO"${mode === 'ZERO' ? ' selected' : ''}>Zero (shut-down)</option>`, `<option value="CUSTOM"${mode === 'CUSTOM' ? ' selected' : ''}>Custom moments</option>`]),
        ];
  return `<select data-ftg-mode="${stateNum}">${options.join('')}</select>`;
}

/** Render the static-structure controls section (rebuilt only when mode/case schema changes). */
export function fatigueControlsHtml(kind, fatigueState, ctx = {}) {
  const s = fatigueState;
  const shoeCases = ctx.shoeCases ?? [];
  const wrcCases = ctx.wrcCases ?? [];
  const uStress = ctx.units?.force ?? (kind === 'shoe' ? 'kN' : 'N');
  const uMom = ctx.units?.moment ?? (kind === 'branch' ? 'kN·m' : 'N·m');

  const shoeFields = [['W', 'W (kN)'], ['WL', 'WL (kN)'], ['WC', 'WC (kN)']];
  const trunnionFields = [['FA', 'FA (N)'], ['FL', 'FL (N)'], ['FC', 'FC (N)'], ['ML', 'ML (N·m)'], ['MC', 'MC (N·m)'], ['MT', 'MT (N·m)']];
  const branchFields = [['ML', 'ML (kN·m)'], ['MC', 'MC (kN·m)'], ['MT', 'MT (kN·m)']];
  const wrcFields = [
    ['P', `P (${uStress})`], ['Vc', `Vc (${uStress})`], ['Vl', `Vl (${uStress})`],
    ['Mc', `Mc (${uMom})`], ['Ml', `Ml (${uMom})`], ['Mt', `Mt (${uMom})`],
  ];

  const state1Inputs = kind === 'shoe' && s.state1Mode === 'CUSTOM'
    ? miniInputsHtml('1', shoeFields, s.state1Custom)
    : kind === 'trunnion' && s.state1Mode === 'CUSTOM'
      ? miniInputsHtml('1', trunnionFields, s.state1Custom)
      : kind === 'branch'
        ? miniInputsHtml('1', branchFields, s.state1Custom)
        : '<small>Uses the solved FE case loads.</small>';

  const state2Inputs = kind === 'shoe' && s.state2Mode === 'CUSTOM'
    ? miniInputsHtml('2', shoeFields, s.state2Custom)
    : kind === 'trunnion' && s.state2Mode === 'CUSTOM'
      ? miniInputsHtml('2', trunnionFields, s.state2Custom)
      : kind === 'branch' && s.state2Mode === 'CUSTOM'
        ? miniInputsHtml('2', branchFields, s.state2Custom)
        : kind === 'nozzle' && s.state2Mode === 'CUSTOM'
          ? miniInputsHtml('2', wrcFields, s.state2Custom)
          : '';

  const solveBtn = kind === 'nozzle' && s.state2Mode !== 'ZERO'
    ? `<div class="ftg__actions"><button type="button" data-act="solveState2Fe"${ctx.state2Solving ? ' disabled' : ''}>${ctx.state2Solving ? 'Solving State 2 FE…' : 'Solve State 2 FE'}</button><small>${esc(ctx.state2Status ?? '')}</small></div>`
    : '';

  return `<div class="ftg__controls" data-role="fatigue-controls">
    <div class="ftg__field">
      <label for="ftg-amp-${kind}">S-N loading</label>
      <select id="ftg-amp-${kind}" data-ftg="amplitude">
        ${Object.values(IIW_AMPLITUDE_MODES).map((m) => `<option value="${m.id}"${s.amplitude === m.id ? ' selected' : ''}>${esc(m.label)}</option>`).join('')}
      </select>
      <small>Knee at 1e7 cycles; CAFL stops vs VA m2 = 5 (§3.2 / §4.3.1)</small>
    </div>
    <div class="ftg__field">
      <label for="ftg-cycles-${kind}">Design cycles</label>
      <input id="ftg-cycles-${kind}" type="number" min="0" step="1000" data-ftg="designCycles" value="${esc(s.designCycles)}">
      <small>Target operating cycles N_design</small>
    </div>
    <div class="ftg__field">
      <label for="ftg-gamma-${kind}">Safety factor γ_M (IIW Table 5.1)</label>
      <input id="ftg-gamma-${kind}" type="number" min="0.1" step="0.05" data-ftg="gammaM" value="${esc(s.gammaM)}">
      <small>Default 1.0 = screening value (IIW Table 5.1: 1.0–1.40)</small>
    </div>
    <div class="ftg__field">
      <label for="ftg-texp-${kind}">Thickness exponent n (IIW Table 3.6)</label>
      <select id="ftg-texp-${kind}" data-ftg="thicknessExponent">
        ${Object.values(IIW_THICKNESS_EXPONENTS).map((t) => `<option value="${t.exponent}"${s.thicknessExponent === t.exponent ? ' selected' : ''}>${esc(t.label)}</option>`).join('')}
      </select>
      <small>Applied for t_eff &gt; 25 mm (§3.5.2.1 Eq. 3.6)</small>
    </div>
    <div class="ftg__loads">
      <div class="ftg__statebox">
        <label>Load state 1 (operating)</label>
        ${stateSelectHtml(kind, 1, s.state1Mode, s.case1Idx, kind === 'shoe' ? shoeCases : wrcCases)}
        ${state1Inputs}
      </div>
      <div class="ftg__statebox">
        <label>Load state 2 (e.g. shut-down)</label>
        ${stateSelectHtml(kind, 2, s.state2Mode, s.case2Idx, kind === 'shoe' ? shoeCases : wrcCases)}
        ${state2Inputs}
        ${solveBtn}
      </div>
    </div>
  </div>`;
}

/** Render the dynamic fatigue results table and IIW provenance block. */
export function fatigueOutputHtml(evaluation, { judging = false } = {}) {
  if (!evaluation) return '<p class="wrc__help">No hot-spot fatigue data yet.</p>';
  if (evaluation.error) return `<p class="wrc__bad">${esc(evaluation.error)}</p>`;
  if (evaluation.state2Required) {
    return `<p class="wrc__help" data-role="fatigue-state2-needed">State 2 (${esc(evaluation.statePair.label2)}) is not solved yet on these dimensions. Click <strong>Solve State 2 FE</strong> above (or select Zero) to compute the two-state stress range.</p>`;
  }

  const first = evaluation.rows[0]?.fatigue;
  const ampClause = IIW_AMPLITUDE_MODES[first?.amplitude ?? 'CONSTANT'].clause;
  const gammaVal = first?.gammaM ?? 1.0;
  const summaryNote = `Mean stress: As-welded — no mean stress correction (f(R) = 1.0, IIW §3.5.1 Category III). Safety factor γ_M = ${gammaVal.toFixed(2)} (IIW §5.3, Table 5.1; default 1.0 is a screening value). Range: ${esc(evaluation.statePair.label1)} minus ${esc(evaluation.statePair.label2)}.`;

  return `<p class="wrc__help" data-role="fatigue-summary">${summaryNote}</p>
    <div class="ftg__wrap"><table class="wrc__table" data-role="fatigue-table">
      <thead><tr>
        <th>Hot spot</th>
        <th>FAT class (Table 3.3)</th>
        <th>Stress range Δσ_hs (MPa)</th>
        <th>Thickness factor f(t)</th>
        <th>Allowable cycles N</th>
        <th>Design cycles</th>
        <th>Usage (N / N_allow)</th>
        <th>Convergence (step 1.1)</th>
        <th>Verdict</th>
      </tr></thead>
      <tbody>${evaluation.rows.map((row) => {
    const f = row.fatigue;
    const isWithheld = f.verdict === FATIGUE_VERDICTS.NO_VERDICT_CONVERGENCE || f.verdict === FATIGUE_VERDICTS.UNREADABLE;
    return `<tr data-hot-spot="${esc(row.key)}">
      <td><strong>${esc(row.label)}</strong><br><small>${esc(row.locationNote)}</small></td>
      <td><div class="ftg__fat-pick">
        <select aria-label="FAT class for ${esc(row.label)}" data-ftg-fat="${esc(row.key)}">
          <option value="90"${f.fat === 90 ? ' selected' : ''}>FAT 90 — load-carrying fillet</option>
          <option value="100"${f.fat === 100 ? ' selected' : ''}>FAT 100 — full-pen / non-load-carrying</option>
        </select>
        <span class="ftg__used-fat">Used: FAT ${f.fat} (IIW Table 3.3)</span>
      </div></td>
      <td>${row.range ? `<strong>${row.range.deltaSigmaMpa.toFixed(1)}</strong><br><small>${esc(rangeMetaText(row.range))}</small>` : '—'}</td>
      <td>${f.thicknessFactor === null ? '—' : `${f.thicknessFactor.toFixed(3)}<br><small>t_eff = ${row.effectiveThicknessMm.toFixed(1)} mm</small>`}</td>
      <td>${isWithheld ? '—' : `${fmtCycles(f.allowableCycles)}${f.slopeUsed ? `<br><small>m = ${f.slopeUsed}</small>` : ''}`}</td>
      <td>${f.designCycles.toLocaleString('en')}</td>
      <td>${fmtUsage(f)}</td>
      ${verdictCell(row.convergence, { judging })}
      ${verdictCellHtml(row)}
    </tr>`;
  }).join('')}</tbody>
    </table></div>
    <p class="ftg__meta" data-role="fatigue-basis">
      <strong>Basis:</strong> ${esc(IIW_DOCUMENT)} — ${esc(IIW_SECTIONS.method)}; ${esc(IIW_SECTIONS.direction)}; ${esc(IIW_SECTIONS.curves)}; ${esc(ampClause)}; ${esc(IIW_SECTIONS.thickness)}; ${esc(IIW_SECTIONS.meanStress)}; ${esc(IIW_SECTIONS.safetyFactor)}.
    </p>`;
}

/** Complete wrapper HTML for initial fatigue section creation. */
export function fatigueSectionHtml(kind, fatigueState, evaluation, ctx = {}) {
  return `<section class="ftg" data-role="fatigue-screen" data-fatigue-model="${esc(kind)}">
    <div class="ftg__head">
      <h3 class="wrc__h3">IIW Structural Hot-Spot Fatigue Screen</h3>
      <span class="ftg__badge">Separate from step 1.2 stress categories &amp; empirical checks</span>
    </div>
    <p class="ftg__basis" data-role="fatigue-doc">${esc(IIW_DOCUMENT)} (§2.2.3, §3.2–§3.5, §4.3.1, §5.3)</p>
    ${fatigueControlsHtml(kind, fatigueState, ctx)}
    <div data-role="fatigue-output">${fatigueOutputHtml(evaluation, ctx)}</div>
  </section>`;
}
