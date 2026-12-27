/**
 * Branch connection: the moment check on the page and in the record (branch-moments.js works it out; nothing is worked out here).
 * Pure: HTML strings and record steps.
 */
import { groupHtml } from '../ui-kit/field-view.js';
import { esc, fixed } from '../ui-kit/fields.js';
import { utilisationHtml } from '../ui-kit/utilisation.js';
import { MOMENT_FIELDS } from './branch-moment-inputs.js';
import { FULL_F_CYCLES, MOMENT_ACTIONS, MOMENT_KINDS, MOMENT_LEGS, MOMENT_LIMITS, MOMENT_SOURCES, OCCASIONAL_FACTOR } from './branch-moments.js';

const name = (id) => MOMENT_SOURCES.find((s) => s.id === id).name;
const list = (names) => names.join(' and ');
const LIMIT_WORDS = Object.freeze({
  sustained: 'Sh, the lower basic allowable of the two pipes at the design temperature (B31.3 302.3.5(c))',
  occasional: `${OCCASIONAL_FACTOR} Sh (B31.3 302.3.6(a))`,
  displacement: 'SA = f(1.25 Sc + 0.25 Sh) (B31.3 302.3.5(d), eq. (1a))',
});

/** The input group: a small table for each leg, a row for each kind of load; then Sc and the cycles. */
export function momentInputsHtml({ prefix, attr }) {
  const table = ([leg, label]) => `<table class="branch__moments" data-role="moment-inputs-${leg}"><caption>${label === 'Run' ? 'On the run, its worse side' : 'On the branch'}</caption>
      <thead><tr><th scope="col">Load</th>${MOMENT_ACTIONS.map(([, action, unit]) => `<th scope="col">${esc(action)}<small>${esc(unit)}</small></th>`).join('')}</tr></thead>
      <tbody>${MOMENT_KINDS.map(([kind, kindLabel]) => `<tr><th scope="row">${esc(kindLabel)}</th>${MOMENT_ACTIONS.map(([a, action, unit]) => `<td><input id="${prefix}-moments-${leg}-${kind}-${a}" ${attr}="moments.${leg}.${kind}.${a}" type="number" step="any" inputmode="decimal" aria-label="${esc(`${label}, ${kindLabel.toLowerCase()}: ${action.toLowerCase()}, ${unit}`)}"></td>`).join('')}</tr>`).join('')}</tbody></table>`;
  return groupHtml('Moments on the connection (optional)', MOMENT_FIELDS, { prefix, attr }, {
    before: `<p class="wrc__fieldhelp">For a stress check to B31.3, from the pipe stress analysis. A row left blank is not checked. In-plane: in the plane of the two pipes' axes. Axial may stay blank for none; the pressure's own force is added. Occasional: the wind or seismic loads alone.</p>${MOMENT_LEGS.map(table).join('')}`,
  });
}

/** The verdict in words: { state: 'pass' | 'fail' | 'none', head, text, beside }; null when no moment is typed. */
export function momentVerdict(m) {
  if (!m) return null;
  if (!m.ok) return { state: 'none', head: m.outside ? 'No verdict for the moments' : 'Moments not calculated', text: m.reasons.join(' '), beside: '' };
  const g = m.status === 'EDITION' ? m.rows.filter((r) => r.status === 'EDITION').reduce((a, b) => (b.ratio > a.ratio ? b : a)) : m.governing;
  const numbers = `${g.name}, ${fixed(g.stress, 1)} MPa against ${fixed(g.limit, 1)} (ratio ${fixed(g.ratio, 3)})`;
  const editions = MOMENT_SOURCES.filter((s) => s.governs).map((s) => `${fixed(g.by[s.id].S, 1)} MPa by ${s.name}, which ${g.by[s.id].pass ? 'passes' : 'fails'}`);
  const legs = m.unchecked.length ? ` The ${m.unchecked[0]} is not checked: no moments are typed for it.` : '';
  const other = m.rows.filter((r) => r.status !== 'EDITION' && r.others.length).map((r) => `${r.name}: ${list(r.others.map((id) => `${fixed(r.by[id].S, 1)} MPa by ${name(id)}`))}, which would ${r.status === 'PASS' ? 'fail' : 'pass'}.`);
  return {
    state: m.status === 'PASS' ? 'pass' : 'fail',
    head: { PASS: 'The moments pass', FAIL: 'The moments do not pass', EDITION: 'Not settled for the moments' }[m.status],
    text: `${m.status === 'EDITION' ? `the two editions of ASME B31J give different answers. ${g.name}, against ${fixed(g.limit, 1)} MPa: ${editions.join('; ')}. Use the edition your project works to.` : `B31.3 with ASME B31J factors. ${m.status === 'PASS' ? 'Highest' : 'Worst'}: ${numbers}.`}${legs}`,
    beside: other.length ? `Another source of factors changes a verdict. ${other.join(' ')} They do not set the verdict here.` : '',
  };
}

export function momentVerdictHtml(m) {
  const v = momentVerdict(m);
  if (!v) return '';
  return `<div class="shoe__verdict ${v.state === 'pass' ? 'shoe__verdict--ok' : 'shoe__verdict--bad'}" data-role="moment-verdict" data-status="${m.ok ? m.status : 'NONE'}"><strong>${esc(v.head)}</strong>: ${esc(v.text)}${v.beside ? ` <strong data-role="moment-other-source">${esc(v.beside)}</strong>` : ''}</div>`;
}

const bars = (m) => m.rows.map((r) => ({ label: `${r.name} (${name(r.governing)})`, value: r.stress, allowable: r.limit, unit: 'MPa', basis: LIMIT_WORDS[r.kind] }));
const three = (i) => `${fixed(i.inPlane)} / ${fixed(i.outOfPlane)} / ${fixed(i.torsion)}`;

/** The section under the factors: the bars, each check by each source, and the factors used. */
export function momentSectionHtml(m) {
  if (!m) return '';
  const head = '<h2 class="wrc__h3">Moments on the connection (B31.3)</h2>';
  const limits = `<details class="wrc__limits"><summary>Limits of the moment check</summary><ol data-role="moment-limits">${MOMENT_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>`;
  if (!m.ok) return `${head}<p class="wrc__help">${esc(m.reasons.join(' '))}</p>${limits}`;
  const cell = (b) => (b.S === undefined ? `<td>—<br><small>${esc(b.why)}</small></td>` : `<td data-pass="${b.pass}">${fixed(b.S, 1)}<br><small>${fixed(b.ratio, 3)}, ${b.pass ? 'passes' : 'fails'}</small></td>`);
  const legs = MOMENT_LEGS.filter(([leg]) => m.rows.some((r) => r.leg === leg));
  const range = m.rows.find((r) => r.leg === 'branch' && r.kind === 'displacement');
  return `${head}
    ${utilisationHtml(bars(m), { role: 'moment-bars' })}
    <div class="branch__wide"><table class="wrc__table" data-role="moment-sources"><caption>Stress in MPa and its ratio to the limit. The verdict is by ASME B31J, both editions; the two on the right stand beside it.</caption><thead><tr><th>Check</th><th>Limit</th>${MOMENT_SOURCES.map((s) => `<th>${esc(s.name)}</th>`).join('')}</tr></thead><tbody>
      ${m.rows.map((r) => `<tr data-moment-row="${r.leg}-${r.kind}"><td>${esc(r.name)}</td><td>${fixed(r.limit, 1)}</td>${MOMENT_SOURCES.map((s) => cell(r.by[s.id])).join('')}</tr>`).join('')}
    </tbody></table></div>
    <div class="branch__wide"><table class="wrc__table" data-role="moment-factors"><caption>Stress intensification factors i on the nominal walls: in-plane / out-of-plane / torsion. Sustained and occasional loads take 0.75·i, at least 1.</caption><thead><tr><th>Leg</th>${MOMENT_SOURCES.map((s) => `<th>${esc(s.name)}</th>`).join('')}</tr></thead><tbody>
      ${legs.map(([leg, label]) => `<tr><td>${esc(label)}</td>${MOMENT_SOURCES.map((s) => `<td>${m.factors[s.id].i ? three(m.factors[s.id].i[leg]) : '—'}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    ${range ? '<div class="shoe__actions"><button type="button" data-act="momentsToFatigue">Use the branch\'s displacement range in the fatigue screen</button></div>' : ''}
    ${limits}`;
}

/** What is still to be typed for the moments, for the line at the top of the inputs. */
export const momentsMissing = (m) => (m && !m.ok ? m.missing ?? [] : []);

const SOURCE = Object.freeze({
  FACTORS: 'ASME B31J-2017 and B31J-2023, Table 1-1, Sketches 2.2 and 2.3, note (7)',
  SUSTAINED: 'ASME B31.3 320.2 and 302.3.5(c), from published descriptions (docs/BRANCH.md section 7)',
  OCCASIONAL: 'ASME B31.3 302.3.6(a), from published descriptions (docs/BRANCH.md section 7)',
  RANGE: 'ASME B31.3 319.4.4 and 302.3.5(d), f as in the 2022 edition, from published descriptions (docs/BRANCH.md section 7)',
});
const EQUATION = Object.freeze({
  sustained: 'SL = √((|Sa| + Sb)² + (2St)²) ≤ Sh; Sb = √((Ii·Mi)² + (Io·Mo)²)/Z, St = It·Mt/2Z, Sa = F/A with the pressure\'s force; I = max(0.75·i, 1); A and Z less corrosion',
  occasional: 'SL + √((|Sa| + Sb)² + (2St)²) of the occasional loads ≤ 1.33 Sh',
  displacement: 'SE = √((|Sa| + Sb)² + (2St)²) ≤ SA; Sb = √((ii·Mi)² + (io·Mo)²)/Z, St = it·Mt/2Z, Sa = io·F/A; nominal A and Z',
});

/** The record's steps. */
export function momentSteps(m) {
  if (!m?.ok) return [];
  const a = m.allowables;
  const governs = MOMENT_SOURCES.filter((s) => s.governs);
  const legs = MOMENT_LEGS.filter(([leg]) => m.rows.some((r) => r.leg === leg));
  const parts = (b) => `Sa ${fixed(b.Sa, 1)}, Sb ${fixed(b.Sb, 1)}, St ${fixed(b.St, 1)}${b.SL ? `, SL ${fixed(b.SL, 1)}` : ''}: ${fixed(b.S, 1)} MPa`;
  return [
    ...legs.map(([leg, label]) => ({ what: `Moments: factors i of the ${label.toLowerCase()}`, equation: 'Table 1-1 of each edition, in-plane / out-of-plane / torsion, nominal walls', numbers: governs.map((s) => `${s.name}: ${three(m.factors[s.id].i[leg])}`).join('; '), source: SOURCE.FACTORS })),
    ...(m.rows.some((r) => r.kind === 'displacement') ? [{ what: 'Moments: allowable displacement stress range', equation: `SA = f(1.25 Sc + 0.25 Sh), f = 20·N^(−1/3), at most 1 (no N typed: f = 1, up to ${FULL_F_CYCLES} cycles)`, numbers: `f ${fixed(a.f, 3)}, Sc ${fixed(a.Sc)}, Sh ${fixed(a.Sh)}: SA ${fixed(a.SA)} MPa`, source: SOURCE.RANGE }] : []),
    ...m.rows.map((r) => ({ what: `Moments: ${r.name.toLowerCase()}`, equation: EQUATION[r.kind], numbers: `${governs.map((s) => `${s.name}: ${parts(r.by[s.id])}`).join('; ')}. Limit ${fixed(r.limit, 1)} MPa`, source: { sustained: SOURCE.SUSTAINED, occasional: SOURCE.OCCASIONAL, displacement: SOURCE.RANGE }[r.kind] })),
  ];
}

/** The record's own section for the moments: the verdict, the bars and the sources side by side. */
export function momentRecordHtml(m) {
  const v = momentVerdict(m);
  if (!v) return '';
  const rows = m.ok ? `${utilisationHtml(bars(m), { role: 'record-moment-bars' })}
<table data-role="record-moment-sources"><tr><th>Check</th><th>Limit, MPa</th>${MOMENT_SOURCES.map((s) => `<th>${esc(s.name)}, MPa</th>`).join('')}</tr>
${m.rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="n">${fixed(r.limit, 1)}</td>${MOMENT_SOURCES.map((s) => `<td class="n">${r.by[s.id].S === undefined ? `— (${esc(r.by[s.id].why)})` : `${fixed(r.by[s.id].S, 1)} (${fixed(r.by[s.id].ratio, 3)})`}</td>`).join('')}</tr>`).join('\n')}
</table>` : '';
  return `<h2>Moments on the connection (B31.3)</h2><p data-role="record-moment-verdict" class="${v.state === 'pass' ? 'pass' : 'fail'}">${esc(v.head)}: ${esc(v.text)}${v.beside ? ` ${esc(v.beside)}` : ''}</p>${rows}`;
}
