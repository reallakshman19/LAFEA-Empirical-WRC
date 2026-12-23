/**
 * Branch connection, the two joints side by side (branch-joint.js): a section through the weld with its dimensions, the
 * table and the convergence plots, for the tab and for the record. Pure: HTML strings, no DOM.
 */
import { dimension, leader, shown, sketchSvg } from '../ui-kit/sketch.js';
import { esc, fixed } from '../ui-kit/fields.js';
import { convergenceHtml, convergenceTableHtml, judgedOf } from '../convergence/convergence-view.js';
import { verdictCell, verdictWords } from '../convergence/verdict-chip.js';
import { JOINTS, JOINT_QUANTITIES, WELD_LEG_BASIS, HOT_SPOT_BASIS, jointRows } from './branch-joint.js';

const W = 640;
const H = 236;
const ROLE = 'branch-joint-sketch';

/** Both joints on one section through the weld, to scale. dims: { runWall, branchWall, padThickness, leg } (mm). */
export function jointSketchSvg({ runWall, branchWall, padThickness = 0, leg }) {
  const T = runWall + padThickness;
  const scale = Math.min(105 / (branchWall + 3 * leg), 120 / (T + 3 * leg));
  const [t, Th, l] = [branchWall * scale, T * scale, leg * scale];
  const top = 178 - Th; // the run's (or pad's) outside surface
  const n = (v) => Number(v.toFixed(2));
  const line = (x1, y1, x2, y2, more) => `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="currentColor" ${more}/>`;
  const half = (x0, joint) => {
    const right = x0 + t + 3 * l; // the section is cut here and at the branch's top
    const up = top - 3 * l;
    const mid = { x: x0 + t / 2, y: top + Th / 2 };
    const toeRun = { x: x0 + t + l, y: mid.y };
    const toeBranch = { x: mid.x, y: top - l };
    const dash = 'stroke-width="1" stroke-dasharray="8 3 2 3" opacity="0.8"';
    const tie = joint.link === 'RIGID' ? `<path data-role="joint-rigid" d="M${n(toeBranch.x)} ${n(toeBranch.y)} V${n(mid.y)} H${n(toeRun.x)}" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>` : `<circle data-role="joint-line" cx="${n(mid.x)}" cy="${n(mid.y)}" r="5" fill="currentColor"/>`;
    return `<g data-joint="${joint.id}"><text x="${n(x0 - 34)}" y="16" font-weight="600" fill="currentColor">${esc(joint.name)}</text>`
      + `<path d="M${n(x0)} ${n(up)} V${n(top + Th)} H${n(right)} M${n(right)} ${n(top)} H${n(x0 + t)} V${n(up)}" fill="none" stroke="currentColor" stroke-width="1.6"/>`
      + `<path d="M${n(x0 + t)} ${n(top - l)} L${n(x0 + t + l)} ${n(top)} H${n(x0 + t)} z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1"/>`
      + line(mid.x, up - 4, mid.x, mid.y, dash) + line(mid.x, mid.y, right + 4, mid.y, dash) + tie
      + [toeRun, toeBranch].map((p) => `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="3" fill="none" stroke="currentColor" stroke-width="1.4"/>`).join('')
      + '</g>';
  };
  const [xa, xb] = [70, 390];
  const edge = (x0) => x0 + t + 3 * l;
  const body = half(xa, JOINTS[0]) + half(xb, JOINTS[1])
    + dimension({ sketch: ROLE, role: 'joint-leg', x1: xa + t, y1: top + Th + 16, x2: xa + t + l, y2: top + Th + 16, dx: l / 2 + 8, dy: 4, label: `weld leg ${shown(Number(leg.toFixed(2)), 'mm')}` })
    + dimension({ sketch: ROLE, role: 'joint-branch-wall', x1: xa, y1: top - 3 * l - 10, x2: xa + t, y2: top - 3 * l - 10, dx: t / 2 + 8, dy: 4, label: `branch wall ${shown(branchWall, 'mm')}` })
    + dimension({ sketch: ROLE, role: 'joint-run-wall', x1: edge(xa) + 14, y1: top, x2: edge(xa) + 14, y2: top + Th, dx: 8, dy: 4, label: padThickness ? `run ${shown(runWall, 'mm')} + pad ${shown(padThickness, 'mm')}` : `run wall ${shown(runWall, 'mm')}` })
    + leader({ role: 'joint-toe-note', x1: xb + t + l, y1: top + Th / 2, x2: edge(xb) + 18, y2: top - l, label: 'toe, in the model' })
    + `<text x="${W - 6}" y="${H - 6}" font-size="11" text-anchor="end" fill="currentColor">Section through the weld, to scale. Dashed: the shells, on the walls' mid-surfaces</text>`;
  return sketchSvg({ width: W, height: H, label: 'Section through the branch weld: the shells joined at one line, and joined as one rigid piece over the weld leg', role: ROLE, body });
}

const change = (v) => (v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(0)} %`);

/** The answer in one line: how far each number moves from the weld-line joint to the rigid one, over the three moments. */
export function jointSummary(line, rigid) {
  const rows = jointRows(line, rigid);
  const parts = JOINT_QUANTITIES.map((q) => {
    const moves = rows.filter((r) => r.quantity === q && r.change !== null).map((r) => r.change).sort((a, b) => a - b);
    return moves.length ? `${{ k: 'k', C: 'C', hot: 'the hot spot' }[q.id]} by ${change(moves[0])} to ${change(moves.at(-1))}` : '';
  }).filter(Boolean);
  return `Over the three moments, making the weld rigid moves ${parts.join(', ')}.`;
}

/** The table. line, rigid: jointNumbers() of the shown mesh (null while solving); studies: { line, rigid } or null. */
export function jointTableHtml(line, rigid, studies = null, { judging = false, words = false } = {}) {
  const verdict = (id, row) => {
    const judged = studies?.[id] && judgedOf(studies[id], `${id}-${row.quantity.id}-${row.key}`);
    if (!judged) return '<td>—</td>';
    return words ? `<td>${esc(verdictWords(judged))}</td>` : verdictCell(judged, { judging });
  };
  const place = (row) => (row.quantity.id !== 'hot' ? '' : [line, rigid].map((x) => x?.hotAt[row.key] || '—').filter((x, i, all) => all.indexOf(x) === i).join('; '));
  let last = null;
  const rows = jointRows(line, rigid).map((row) => {
    const head = row.quantity === last ? '' : `<tr><th colspan="6" scope="rowgroup">${esc(row.quantity.name)}</th></tr>`;
    last = row.quantity;
    return `${head}<tr data-joint-row="${row.quantity.id}-${row.key}"><td class="cv-cell">${esc(row.label)}${place(row) ? `<small>${words ? ', ' : ''}${esc(place(row))}</small>` : ''}</td><td>${fixed(row.line)}</td>${verdict('line', row)}<td>${fixed(row.rigid)}</td>${verdict('rigid', row)}<td class="cv-cell">${change(row.change)}</td></tr>`;
  });
  return `<div style="max-width:100%;overflow-x:auto"><table class="wrc__table" data-role="branch-joint-table"><thead><tr><th>Moment on the branch</th><th>${JOINTS[0].name}</th><th>Convergence</th><th>${JOINTS[1].name}</th><th>Convergence</th><th>Rigid against line</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

const noHotSpot = (numbers) => numbers && numbers.hot.inPlane === null;
export const jointNoteHtml = (leg, numbers) => `<p class="wrc__help" data-role="branch-joint-note">Weld leg ${fixed(leg)} mm: ${esc(WELD_LEG_BASIS)}. Hot spot: ${esc(HOT_SPOT_BASIS)}.${noHotSpot(numbers) ? ' <strong>No hot spot here:</strong> the pad is too narrow, so the outer reading point falls past its edge.' : ''}</p>`;

export function jointConvergenceHtml(studies, options = {}) {
  return JOINTS.filter(({ id }) => studies[id]).map(({ id, name }) => `<div data-joint-convergence="${id}"><h3 class="kit__h2">${esc(name)}</h3>${convergenceHtml(studies[id], { open: false, ...options })}</div>`).join('');
}

/** The record's section: joint is the panel's finished run, { leg, dims, line, rigid, studies, counts }. */
export function jointRecordHtml(joint) {
  const tables = JOINTS.map(({ id, name }) => (joint.studies[id].meshes.length < 3 ? '' : `<h3>${esc(name)}: convergence on three meshes</h3>${convergenceTableHtml(joint.studies[id])}`)).join('');
  return `<h2 data-role="record-joint">Shell FE: how much the joint matters</h2><div class="sketch">${jointSketchSvg(joint.dims)}</div><p>${esc(jointSummary(joint.line, joint.rigid))}</p>${jointTableHtml(joint.line, joint.rigid, joint.studies, { words: true })}${jointNoteHtml(joint.leg, joint.line)}${tables || '<p>Convergence is not judged: it needs three meshes.</p>'}`;
}
