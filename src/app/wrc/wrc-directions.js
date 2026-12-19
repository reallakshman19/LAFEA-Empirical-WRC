/**
 * The directions of the loads: as entered (the default), or the worst of every direction, for loads whose
 * directions are not known or that reverse. Not a WRC 537 rule. Any shell.
 *
 * The worst is an exact search: every sign combination of the loads that are not zero (up to 2^6 = 64), with the
 * pressure as entered. The pressure does not reverse with the loads, so no shortcut on the loads alone is safe: a
 * combination that looks mild without pressure can govern with it.
 *
 * One run holds all the search needs. Each stress component belongs to one load and is proportional to it, sign
 * included, so reversing a load reverses its components and nothing else. The search sums the components of the
 * as-entered run with each combination's signs, adds the pressure stress, and ranks the combinations; the calculator
 * then runs the one that governs in full (calculateWrc537), so every number shown comes from a normal run.
 * Pure: no DOM.
 */
import { pressureAt } from './wrc-pressure.js';
import { highestIntensity } from './wrc-maximum-curves.js';

export const WRC_LOAD_DIRECTIONS = Object.freeze({
  AS_ENTERED: 'As entered (default)',
  WORST: 'Worst of every direction',
});
export const WRC_LOAD_DIRECTIONS_HELP = 'As entered: each load\'s sign as typed, as WRC 537 takes it. '
  + 'Worst of every direction: every combination of signs of the loads is tried, with the pressure as entered, and the worst is kept: the highest '
  + 'code-check ratio, or the highest stress intensity when no allowable is given. The notes name the directions that govern. Use it when the '
  + 'directions are not known, or when the loads reverse.';
export const WRC_LOAD_DIRECTIONS_TEXT = 'Load directions: the worst of every direction (not a WRC 537 rule). Every combination of signs of the loads '
  + 'was tried, with the pressure as entered, and the worst kept.';
/** The shell FE cross-check runs one set of loads, so it stays with the ones entered. */
export const WRC_LOAD_DIRECTIONS_FE_TEXT = 'The shell FE comparison uses the loads as entered, not the worst direction.';
export function loadDirectionsMode(input) { return input?.loadDirections === 'WORST' ? 'WORST' : 'AS_ENTERED'; }

const LOAD_KEYS = Object.freeze(['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt']);
/** The stored load of a sphere's component (V2 is kept as Vc, and so on). */
const STORED = Object.freeze({ V2: 'Vc', V1: 'Vl', M1: 'Mc', M2: 'Ml', MT: 'Mt' });
const loadOf = (component) => { const name = component.replace(/(?:mem|bend)$/u, ''); return STORED[name] ?? name; };
/** Two combinations closer than this (relative) count as equal, so rounding does not pick the directions. */
const TIE = 1e-10;

function tresca(a, b, tau) {
  const d = Math.sqrt((a - b) ** 2 + 4 * tau ** 2);
  const p1 = 0.5 * (a + b + d);
  const p2 = 0.5 * (a + b - d);
  return Math.max(Math.abs(p1 - p2), Math.abs(p1), Math.abs(p2));
}

/** Per point: each load's stress components as entered, and the pressure's. */
function pointStates(r) {
  const c = r.components;
  const families = { circ: c.circumferential ?? c.tangential, long: c.longitudinal ?? c.radial, shear: c.shear };
  return r.rows.map(({ location }, i) => {
    const surface = pressureAt(r.pressureStress, location);
    const byLoad = Object.fromEntries(LOAD_KEYS.map((k) => [k, { circ: 0, long: 0, circMem: 0, longMem: 0, shear: 0 }]));
    for (const family of ['circ', 'long', 'shear']) {
      for (const [name, values] of Object.entries(families[family])) {
        const load = byLoad[loadOf(name)];
        load[family] += values[i];
        if (name.endsWith('mem')) load[`${family}Mem`] += values[i];
      }
    }
    return { byLoad, surface, raised: raisedStates(r.maximum, i) };
  });
}

/**
 * With a sphere's maximum curves (wrc-maximum-curves.js), what each raised value adds at point `i`, per load: like a
 * component it is proportional to its load, sign included. Whether it is used is decided for each combination.
 */
function raisedStates(maximum, i) {
  if (!maximum) return null;
  return [['circ', 'tangential'], ['long', 'radial']].flatMap(([family, name]) => Object.entries(maximum.deltas[name])
    .map(([component, values]) => ({ family, load: loadOf(component), membrane: component.endsWith('mem'), value: values[i] })));
}

/**
 * The sign combination that governs a calculated result `r` (one location, loads as entered). Returns
 * { signs, reversed, criterion, score, stressIntensity, highest }: `signs` is +1 (as entered) or −1 (reversed) per load,
 * `reversed` the loads turned round, `score` the governing combination's value of the criterion, `stressIntensity` its
 * stress intensity, `highest` the highest stress intensity of any.
 * The criterion is the highest ratio of the code-check items that depend on the directions (RATIO), or the highest stress
 * intensity with no allowable (INTENSITY). A tie goes to the higher stress intensity, then the fewest loads reversed.
 */
export function worstDirections(r) {
  const points = pointStates(r);
  const active = LOAD_KEYS.filter((k) => r.loadsBase[k] !== 0);
  // Pm comes from the pressure alone, and the highest shear around the attachment (wrc-shear-check.js) does not change
  // when a load turns: both are the same in every direction and must not hide the items that differ.
  const items = (r.codeCheck?.items ?? []).filter((i) => i.id !== 'PM' && i.id !== 'SHEAR');
  const membranePressure = r.pressureStress;
  const combinations = [...Array(2 ** active.length).keys()]
    .map((n) => active.filter((_, bit) => (n >> bit) & 1))
    .sort((a, b) => a.length - b.length);
  let best = null;
  let highest = 0;
  for (const reversed of combinations) {
    let total = 0;
    let membrane = 0;
    for (const { byLoad, surface, raised } of points) {
      const s = { circ: 0, long: 0, circMem: 0, longMem: 0, shear: 0 };
      for (const k of active) {
        const sign = reversed.includes(k) ? -1 : 1;
        for (const part of Object.keys(s)) s[part] += sign * byLoad[k][part];
      }
      total = Math.max(total, tresca(s.circ + surface.circumferential, s.long + surface.longitudinal, s.shear));
      membrane = Math.max(membrane, tresca(s.circMem + membranePressure.circumferential, s.longMem + membranePressure.longitudinal, s.shear));
      if (raised) {
        const add = (family, membraneOnly) => raised.filter((d) => d.family === family && (d.membrane || !membraneOnly)).map((d) => (reversed.includes(d.load) ? -d.value : d.value));
        total = Math.max(total, highestIntensity(s.circ + surface.circumferential, add('circ', false), s.long + surface.longitudinal, add('long', false), s.shear).value);
        membrane = Math.max(membrane, highestIntensity(s.circMem + membranePressure.circumferential, add('circ', true), s.longMem + membranePressure.longitudinal, add('long', true), s.shear).value);
      }
    }
    const score = items.length ? Math.max(...items.map((i) => (i.id === 'PL' ? membrane : total) / i.limit)) : total;
    highest = Math.max(highest, total);
    const higher = (a, b) => a > b * (1 + TIE);
    if (!best || higher(score, best.score) || (!higher(best.score, score) && higher(total, best.stressIntensity))) {
      best = { score, stressIntensity: total, reversed };
    }
  }
  return {
    signs: Object.fromEntries(LOAD_KEYS.map((k) => [k, best.reversed.includes(k) ? -1 : 1])),
    reversed: best.reversed,
    criterion: items.length ? 'RATIO' : 'INTENSITY',
    score: best.score,
    stressIntensity: best.stressIntensity,
    highest,
  };
}

/** `loads` with the signs of a combination applied; a load left as entered keeps its typed value. */
export function turnedLoads(loads, signs) {
  return Object.fromEntries(Object.entries(loads ?? {}).map(([k, v]) => [k, signs[k] === -1 ? -Number(v) : v]));
}

/**
 * The note on a result: what was searched, and the directions that govern. `names` gives a sphere's load names;
 * `stress(value)` writes a stress with its unit.
 */
export function directionsNote(found, loadsBase, { names = {}, stress }) {
  const name = (k) => names[k] ?? k;
  const list = LOAD_KEYS.filter((k) => loadsBase[k] !== 0).map((k) => `${name(k)} ${loadsBase[k] < 0 ? '−' : '+'}`);
  const by = found.criterion === 'RATIO' ? 'code-check ratio' : 'stress intensity';
  const governs = list.length
    ? ` By the highest ${by}, the governing directions are ${list.join(', ')}: ${found.reversed.length ? `${found.reversed.map(name).join(', ')} reversed from the loads entered` : 'the loads as entered'}.`
    : ' There are no loads to reverse.';
  const other = found.highest > found.stressIntensity * (1 + 1e-9)
    ? ` Another direction has a higher stress intensity, ${stress(found.highest)}, but a lower code-check ratio.` : '';
  return `${WRC_LOAD_DIRECTIONS_TEXT}${governs}${other}`;
}
