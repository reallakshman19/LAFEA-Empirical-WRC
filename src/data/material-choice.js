/**
 * A material chosen from II-D's physical property tables on any tab (docs/ENGINEERING-DATABASE.md): its dropdown, its
 * E, mean expansion coefficient and Poisson's ratio with their sources, and what happens to them when an input changes.
 * Answers are those of engineering-db.js: { ok: true, value, source } or { ok: false, problem }. Pure: no DOM.
 */
import { getPath, isBlank, setPath } from '../app/ui-kit/fields.js';
import { EXPANSION_ROWS, MATERIALS, MODULUS_ROWS, PHYSICAL_SOURCE } from './physical-properties.js';

const refuse = (problem) => ({ ok: false, problem });
const temperature = (v) => (isBlank(v) ? NaN : Number(v));
const shown = (t) => String(Number(t.toFixed(1)));
const cite = ({ table, page }, note) => ({ ...PHYSICAL_SOURCE, table: `${table}, p. ${page}`, note });

/** The material dropdown, in groups. */
export function physicalMaterialOptions() {
  const groups = new Map();
  for (const [value, m] of Object.entries(MATERIALS)) groups.set(m.group, [...(groups.get(m.group) ?? []), { value, label: m.also ? `${value} (${m.also})` : value }]);
  return [...groups].map(([label, options]) => ({ label, options }));
}

/** A table's value at a temperature, linear between its columns, or why it has none. */
function at({ table, row, T }, values, tempC) {
  const last = T[values.length - 1];
  if (tempC < T[0] || tempC > last) return refuse(`${table} gives ${row} from ${T[0]} to ${last} °C; ${shown(tempC)} °C was asked for.`);
  const hi = T.findIndex((t) => t >= tempC);
  return { ok: true, value: T[hi] === tempC ? values[hi] : values[hi - 1] + ((tempC - T[hi - 1]) / (T[hi] - T[hi - 1])) * (values[hi] - values[hi - 1]) };
}

/** E (MPa, to the nearest 1) at a temperature (°C). */
export function elasticModulus(material, tempC) {
  const m = MATERIALS[material];
  if (!m) return refuse(`${material} is not in the database.`);
  const T = temperature(tempC);
  if (!Number.isFinite(T)) return refuse('Give the temperature to fill E.');
  const row = MODULUS_ROWS[m.E];
  const E = at(row, row.E, T);
  return E.ok ? { ok: true, value: Math.round(E.value * 1000), source: cite(row, `${row.row}, ${shown(T)} °C`) } : E;
}

/**
 * The mean expansion coefficient (1/°C, 4 figures) between two temperatures. The table's B is the mean from 20 °C, so
 * from Ta to T it is [B(T)(T − 20) − B(Ta)(Ta − 20)] / (T − Ta).
 */
export function meanExpansion(material, fromC, toC) {
  const m = MATERIALS[material];
  if (!m) return refuse(`${material} is not in the database.`);
  if (!m.B) return refuse(m.refused.B);
  const [Ta, T] = [temperature(fromC), temperature(toC)];
  if (!Number.isFinite(Ta) || !Number.isFinite(T)) return refuse('Give the temperatures to fill α.');
  if (!(T > Ta)) return refuse('The hot temperature must be above the ambient one to fill α.');
  const row = EXPANSION_ROWS[m.B];
  const [a, b] = [at(row, row.B, Ta), at(row, row.B, T)];
  if (!a.ok || !b.ok) return a.ok ? b : a;
  const mean = (b.value * (T - 20) - a.value * (Ta - 20)) / (T - Ta);
  return { ok: true, value: Number((mean * 1e-6).toPrecision(4)), source: cite(row, `${row.row}, mean from ${shown(Ta)} to ${shown(T)} °C by coefficient B`) };
}

/** Poisson's ratio: Table PRD gives one value, with no temperature. */
export function poissonsRatio(material) {
  const m = MATERIALS[material];
  if (!m) return refuse(`${material} is not in the database.`);
  if (!m.nu) return refuse(m.refused.nu);
  return { ok: true, value: m.nu[0], source: cite({ table: 'Table PRD', page: 1154 }, m.nu[1]) };
}

/** What the dropdown says under it: `filled` ('E and ν') when all are, else why one is not. */
export function materialNote(answers, filled) {
  const all = Object.values(answers);
  if (!all.length) return `Not chosen: type ${filled}.`;
  const problems = [...new Set(all.filter((a) => !a.ok).map((a) => a.problem))];
  return problems.length ? `Not everything is filled. ${problems.join(' ')}` : `Fills ${filled}.`;
}

/**
 * The case `after` one input (`changed`, a path) changed. `answers(case)` gives { path: lookup answer }, none when no
 * material is chosen. A new material fills every value. Any other input (a temperature) refills a value whose answer it
 * changed, unless that was overridden. What the database cannot give is left blank, so it shows as required.
 */
export function withMaterialFilled(before, after, changed, materialPath, answers) {
  const old = answers(before);
  const out = structuredClone(after);
  for (const [path, now] of Object.entries(answers(after))) {
    const held = getPath(after, path);
    const was = old[path];
    const untouched = isBlank(held) || (was?.ok && Number(held) === was.value);
    const moved = was?.ok !== now.ok || was?.value !== now.value;
    if (path !== changed && (changed === materialPath || (moved && untouched))) setPath(out, path, now.ok ? now.value : '');
  }
  return out;
}
