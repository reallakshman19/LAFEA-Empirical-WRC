/**
 * Two joints side by side (joints.js): a section through the weld with its dimensions, the table and the convergence plots,
 * for a tab and for its record. Pure: HTML strings, no DOM.
 */
import { dimension, leader, shown, sketchSvg } from '../ui-kit/sketch.js';
import { esc, fixed } from '../ui-kit/fields.js';
import { convergenceHtml, convergenceTableHtml, judgedOf } from '../convergence/convergence-view.js';
import { verdictCell, verdictWords } from '../convergence/verdict-chip.js';
import { JOINTS } from './joints.js';

/** True when the section can be drawn: walls and a leg more than 0, and a pad's thickness, where there is a pad, not blank. */
export const jointDrawable = ({ runWall, branchWall, padThickness = 0, leg }) => runWall > 0 && branchWall > 0 && leg > 0 && padThickness >= 0;

const W = 640;
const H = 236;

/**
 * Both joints on one section through the weld, to scale. dims: { runWall, branchWall, padThickness, leg } (mm), the walls of
 * the pipe welded to and of the tube welded on; run, tube: what the page calls them.
 */
export function jointSketchSvg({ runWall, branchWall, padThickness = 0, leg }, { role, run, tube }) {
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
    + dimension({ sketch: role, role: 'joint-leg', x1: xa + t, y1: top + Th + 16, x2: xa + t + l, y2: top + Th + 16, dx: l / 2 + 8, dy: 4, label: `weld leg ${shown(Number(leg.toFixed(2)), 'mm')}` })
    + dimension({ sketch: role, role: 'joint-branch-wall', x1: xa, y1: top - 3 * l - 10, x2: xa + t, y2: top - 3 * l - 10, dx: t / 2 + 8, dy: 4, label: `${tube} wall ${shown(branchWall, 'mm')}` })
    + dimension({ sketch: role, role: 'joint-run-wall', x1: edge(xa) + 14, y1: top, x2: edge(xa) + 14, y2: top + Th, dx: 8, dy: 4, label: padThickness ? `${run} ${shown(runWall, 'mm')} + pad ${shown(padThickness, 'mm')}` : `${run} wall ${shown(runWall, 'mm')}` })
    + leader({ role: 'joint-toe-note', x1: xb + t + l, y1: top + Th / 2, x2: edge(xb) + 18, y2: top - l, label: 'toe, in the model' })
    + `<text x="${W - 6}" y="${H - 6}" font-size="11" text-anchor="end" fill="currentColor">Section through the weld, to scale. Dashed: the shells, on the walls' mid-surfaces</text>`;
  return sketchSvg({ width: W, height: H, label: `Section through the ${tube}'s weld: the shells joined at one line, and joined as one rigid piece over the weld leg`, role, body });
}

export const changeText = (v) => (v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(0)} %`);

/** The answer in words: how far each group's numbers move from the weld-line joint to the rigid one. names: { group: name }. */
export function movesText(rows, names) {
  return Object.entries(names).map(([group, name]) => {
    const moves = rows.filter((r) => r.group === group && r.change !== null).map((r) => r.change).sort((a, b) => a - b);
    return moves.length ? `${name} by ${changeText(moves[0])}${moves.length > 1 ? ` to ${changeText(moves.at(-1))}` : ''}` : '';
  }).filter(Boolean).join(', ');
}

/**
 * The table. rows: { id, group, title, label, place, line, rigid, change, digits }, a group's rows together; studies:
 * { line, rigid } whose items are `${joint}-${row.id}`, or null; words: verdicts in words, for paper.
 */
export function pairTableHtml(rows, { role, head, studies = null, judging = false, words = false }) {
  const verdict = (id, row) => {
    const judged = studies?.[id] && judgedOf(studies[id], `${id}-${row.id}`);
    if (!judged) return '<td>—</td>';
    return words ? `<td>${esc(verdictWords(judged))}</td>` : verdictCell(judged, { judging });
  };
  let last = null;
  const body = rows.map((row) => {
    const title = row.group === last ? '' : `<tr><th colspan="6" scope="rowgroup">${esc(row.title)}</th></tr>`;
    last = row.group;
    return `${title}<tr data-joint-row="${row.id}"><td class="cv-cell">${esc(row.label)}${row.place ? `<small>${words ? ', ' : ''}${esc(row.place)}</small>` : ''}</td><td>${fixed(row.line, row.digits)}</td>${verdict('line', row)}<td>${fixed(row.rigid, row.digits)}</td>${verdict('rigid', row)}<td class="cv-cell">${changeText(row.change)}</td></tr>`;
  });
  return `<div style="max-width:100%;overflow-x:auto"><table class="wrc__table" data-role="${role}"><thead><tr><th>${esc(head)}</th><th>${JOINTS[0].name}</th><th>Convergence</th><th>${JOINTS[1].name}</th><th>Convergence</th><th>Rigid against line</th></tr></thead><tbody>${body.join('')}</tbody></table></div>`;
}

/** Where both joints' numbers were read: once when it is the same place. */
export const placesText = (...places) => places.map((x) => x || '—').filter((x, i, all) => all.indexOf(x) === i).join('; ');

export function jointConvergenceHtml(studies, options = {}) {
  return JOINTS.filter(({ id }) => studies[id]).map(({ id, name }) => `<div data-joint-convergence="${id}"><h3 class="kit__h2">${esc(name)}</h3>${convergenceHtml(studies[id], { open: false, ...options })}</div>`).join('');
}

/** Both joints' convergence as tables, for a record. */
export function jointConvergenceTables(studies) {
  const tables = JOINTS.map(({ id, name }) => (studies[id].meshes.length < 3 ? '' : `<h3>${esc(name)}: convergence on three meshes</h3>${convergenceTableHtml(studies[id])}`)).join('');
  return tables || '<p>Convergence is not judged: it needs three meshes.</p>';
}
