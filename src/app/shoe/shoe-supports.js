/**
 * Decision 25, batch 6a: many supports at once. A job has dozens of supports with the same shoe; each has its own
 * loads. The supports are pasted as one table (shoe-loads.js with { supports: true }) and each is checked with this
 * shoe, exactly as the calculator checks its own load cases (SHOE-B6-AC1: the same as running them one by one).
 *
 * A row's kind and pressure come from the table; where the table has none, from the shoe's own load case of the same
 * name (so the kinds are set once, in the load cases), else Sustained and the design pressure.
 * WRC 537 is left out here, as it is from the verdict (a second opinion, shown for one case at a time). Pure: no DOM.
 */
import { checkLoadCase, normalizeLoadCase, normalizeShoeCase, prepareShoeCase, shoeCaseProblems } from './shoe-case.js';

/** The supports a parsed table holds, in the order they first appear: [{ tag, cases }]. */
export function supportsFromPaste(parsed, shoeCases = []) {
  if (parsed.problems.length) return { supports: null, problems: parsed.problems };
  if (!parsed.rows.length) return { supports: null, problems: ['Paste a table with a header row and at least one row of loads.'] };
  const own = new Map(shoeCases.map((c) => [String(c.name).trim().toLowerCase(), c]));
  const byTag = new Map();
  for (const row of parsed.rows) {
    const same = own.get(row.name.trim().toLowerCase());
    if (!byTag.has(row.support)) byTag.set(row.support, []);
    byTag.get(row.support).push(normalizeLoadCase({
      name: row.name,
      kind: row.kind ?? same?.kind ?? 'SUSTAINED',
      W: row.W, WL: row.WL, WC: row.WC,
      pressure: row.pressure ?? same?.pressure ?? '',
    }));
  }
  return { supports: [...byTag].map(([tag, cases]) => ({ tag, cases })), problems: [] };
}

const worstOf = (items) => items.reduce((a, b) => (b.ratio > a.ratio ? b : a));

/**
 * A complete case through Kellogg, the weld and the shoe section for every load case (no WRC 537), as runShoeCase
 * gives its verdict: { ok: false, problems } or { ok: true, pass, worst: { ratio, where, check, caseName }, byCheck:
 * { Kellogg, Weld, 'Shoe section' } (the worst ratio of each) }. Shared with the sizes (shoe-sizes.js).
 */
export function shoeVerdict(c, prepare = () => prepareShoeCase(c)) {
  const problems = shoeCaseProblems(c);
  if (problems.length) return { ok: false, problems, pass: false };
  const p = prepare();
  const checked = c.cases.map((lc) => checkLoadCase(p, lc, { wrc: false }));
  const all = checked.flatMap((x) => x.items.map((i) => ({ ...i, caseName: x.name })));
  const byCheck = {};
  for (const check of ['Kellogg', 'Weld', 'Shoe section']) {
    const of = all.filter((i) => i.check === check);
    byCheck[check] = of.length ? worstOf(of).ratio : null;
  }
  return { ok: true, pass: checked.every((x) => x.pass), worst: worstOf(all), byCheck };
}

/** The counts and the worst of a list of verdicts. */
export function tally(list) {
  const ran = list.filter((s) => s.ok);
  return {
    count: list.length,
    passing: ran.filter((s) => s.pass).length,
    failing: ran.filter((s) => !s.pass).length,
    blocked: list.length - ran.length,
    worst: ran.length ? ran.reduce((a, b) => (b.worst.ratio > a.worst.ratio ? b : a)) : null,
  };
}

/**
 * Every support of a shoe case through Kellogg, the weld and the shoe section.
 * Returns { supports: [{ tag, cases, ...shoeVerdict }], count, passing, failing, blocked, worst }.
 */
export function runSupports(raw) {
  const c = normalizeShoeCase(raw);
  let prepared = null; // the same shoe for every support: prepared once, when the first one can be checked
  const prepare = () => (prepared ??= prepareShoeCase(c));
  const supports = c.supports.map((s) => ({ tag: s.tag, cases: s.cases.length, ...shoeVerdict({ ...c, cases: s.cases }, prepare) }));
  return { supports, ...tally(supports) };
}
