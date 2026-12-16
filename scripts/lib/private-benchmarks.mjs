/**
 * Decision 25, batch 1: the private pipe-shoe benchmarks.
 *
 * The owner's shoe workbook is company copyright, so neither it nor its numbers enter this public repo. Excel
 * recalculates it for every case on the owner's machine (a script kept outside the repo) and writes oracle.json
 * outside the repo too. Checks that need it call requireShoeOracle(): on a machine without it (CI) they stop with
 * exit code 78, which scripts/run-all-checks.mjs reports as SKIPPED with the reason, never as a pass.
 *
 * Where the oracle is: the environment variable SHOE_ORACLE, else D:/CodeE/_cache/shoe-oracle/oracle.json.
 */
import fs from 'node:fs';

export const SKIP_EXIT_CODE = 78;
export const DEFAULT_SHOE_ORACLE = 'D:/CodeE/_cache/shoe-oracle/oracle.json';
export const LOAD_CASES = Object.freeze(['Sustain', 'Thermal', 'Hydrotest', 'Occasional', 'Blast']);

export const shoeOraclePath = () => process.env.SHOE_ORACLE || DEFAULT_SHOE_ORACLE;

/** { available: true, path, data } or { available: false, path, reason }. */
export function loadShoeOracle(file = shoeOraclePath()) {
  if (!fs.existsSync(file)) return { available: false, path: file, reason: `private benchmarks not here (${file})` };
  try {
    return { available: true, path: file, data: JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (error) {
    return { available: false, path: file, reason: `private benchmarks unreadable (${error.message})` };
  }
}

/** The oracle, or exit 78 (SKIPPED) with the reason as the last line printed. */
export function requireShoeOracle() {
  const oracle = loadShoeOracle();
  if (!oracle.available) {
    console.log(oracle.reason);
    process.exit(SKIP_EXIT_CODE);
  }
  return oracle.data;
}

const sameNumber = (a, b) => Number.isFinite(Number(a)) && Number(a) === Number(b);
/** Pipe sizes listed in a template block (address -> value): column CK below its header row. */
const sizesIn = (block, firstRow) => Object.entries(block ?? {})
  .filter(([addr, v]) => /^CK\d+$/u.test(addr) && Number(addr.slice(2)) >= firstRow && Number.isFinite(Number(v)))
  .map(([, v]) => Number(v));

/**
 * Problems with an oracle, as plain sentences (empty when complete):
 * - every local-stress case is there once: each material's template sizes × pad Y/N × the five load cases;
 * - each case's own inputs are in its cells (so Excel really recalculated with them);
 * - every weld case carries its own inputs.
 */
export function validateShoeOracle(data) {
  const problems = [];
  if (!Array.isArray(data?.localStress) || !Array.isArray(data?.weld)) return ['the oracle has no localStress or weld list'];
  const sizes = { CS: sizesIn(data.templates?.localStressCS, 46), SS: sizesIn(data.templates?.localStressSS, 84) };
  const seen = new Set();
  data.localStress.forEach((run, i) => {
    const { inputs: x, cells: c } = run ?? {};
    const key = `${x?.material} ${x?.nps} ${x?.pad} ${x?.loadCase}`;
    if (seen.has(key)) problems.push(`local case ${i}: ${key} is repeated`);
    seen.add(key);
    if (c?.N14 !== x?.material || !sameNumber(c?.N16, x?.nps) || c?.N19 !== x?.pad
      || String(c?.AH22).toLowerCase() !== String(x?.loadCase).toLowerCase()) {
      problems.push(`local case ${i}: ${key} is not what its cells hold, so Excel did not recalculate it`);
    }
  });
  for (const [material, list] of Object.entries(sizes)) {
    if (!list.length) problems.push(`no ${material} template sizes`);
    for (const nps of list) for (const pad of ['Y', 'N']) for (const loadCase of LOAD_CASES) {
      if (!seen.has(`${material} ${nps} ${pad} ${loadCase}`)) problems.push(`missing local case ${material} ${nps} ${pad} ${loadCase}`);
    }
  }
  data.weld.forEach((run, i) => {
    const { inputs: x, cells: c } = run ?? {};
    if (c?.K21 !== x?.shoeLoad || c?.K22 !== x?.material || !sameNumber(c?.K24, x?.nps)) {
      problems.push(`weld case ${i}: ${x?.shoeLoad} ${x?.material} ${x?.nps} is not what its cells hold`);
    }
  });
  if (!data.weld.length) problems.push('no weld cases');
  return problems;
}
