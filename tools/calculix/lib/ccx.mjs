/**
 * Runs CalculiX (ccx) on a deck and reads its printed results. Used only by tools/calculix: the app never needs ccx.
 * The table reader for .dat files is the one the NC01 shell benchmarks use (scripts/nc01-shell/common.mjs).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const CCX = process.env.CCX || 'ccx';

/** The installed CalculiX version, or null when there is none. */
export function ccxVersion() {
  const probe = spawnSync(CCX, ['-v'], { encoding: 'utf8' });
  if (probe.error) return null;
  return `${probe.stdout}${probe.stderr}`.match(/Version\s+([\d.]+)/i)?.[1] ?? 'unknown';
}

/** Runs one deck in its own folder. Any CalculiX *ERROR, a bad exit or a missing "Job finished" throws. */
export function runDeck(root, name, deck, { threads = 2, timeout = 900000 } = {}) {
  const dir = resolve(root, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'model.inp'), deck);
  const started = Date.now();
  const run = spawnSync(CCX, ['-i', 'model'], {
    cwd: dir, encoding: 'utf8', timeout, maxBuffer: 1 << 28,
    env: { ...process.env, OMP_NUM_THREADS: String(threads), LC_ALL: 'C', TZ: 'UTC' },
  });
  const out = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  writeFileSync(join(dir, 'solver.log'), out);
  if (run.error) throw run.error;
  const errors = out.split('\n').filter((l) => l.includes('*ERROR'));
  if (run.status !== 0 || errors.length || !out.includes('Job finished')) {
    throw new Error(`${name}: CalculiX did not complete (exit ${run.status}). ${errors.slice(0, 3).join(' | ')} See ${dir}/solver.log`);
  }
  const read = (file) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), 'utf8') : '');
  return { dir, dat: read('model.dat'), seconds: (Date.now() - started) / 1000 };
}

/**
 * Every table in a .dat file, in order: { title, rows }, rows as arrays of numbers. A title is a line with letters that
 * is not a row; a blank line ends a table once it has rows.
 */
export function datTables(text) {
  const tables = [];
  let current = null;
  for (const line of text.split(/\r?\n/u)) {
    if (!line.trim()) continue;
    // Shell stresses end with the name of CalculiX's own shell orientation: not a value.
    const parts = line.trim().replace(/\s+_shell_\d+$/u, '').split(/\s+/u);
    const values = parts.map(Number);
    if (values.every((v) => Number.isFinite(v))) current?.rows.push(values);
    else { current = { title: line.trim(), rows: [] }; tables.push(current); }
  }
  return tables;
}

export const tablesOf = (text, pattern) => datTables(text).filter((t) => pattern.test(t.title));
