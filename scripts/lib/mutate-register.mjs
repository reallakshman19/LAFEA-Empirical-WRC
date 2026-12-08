/**
 * Modelling tool spec, core step C0: loaded with `node --import` by falsify.mjs, before the check runs.
 *
 * The mutations (environment variable MUTATIONS, JSON) are applied in memory, never on disk:
 * - to modules the check imports (mutate-hooks.mjs);
 * - to files the check reads as text with fs.readFileSync or fs.promises.readFile (a source guard reads code
 *   rather than running it), through the same rule: `find` must occur exactly once, or the run exits with code 3.
 */
import fs from 'node:fs';
import { register, syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mutations = JSON.parse(process.env.MUTATIONS ?? '[]');
const root = process.env.MUTATIONS_ROOT ?? process.cwd();
register('./mutate-hooks.mjs', { parentURL: import.meta.url, data: { mutations, root } });

const norm = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
const byPath = new Map();
for (const m of mutations) {
  const p = norm(path.resolve(root, m.file));
  byPath.set(p, [...(byPath.get(p) ?? []), m]);
}

function mutateText(file, text) {
  let list = null;
  if (typeof file === 'string') list = byPath.get(norm(file));
  else if (file instanceof URL) list = byPath.get(norm(fileURLToPath(file)));
  if (!list) return text;
  let source = String(text).replace(/\r\n/gu, '\n');
  for (const m of list) {
    const find = m.find.replace(/\r\n/gu, '\n');
    const count = source.split(find).length - 1;
    if (count !== 1) {
      process.stderr.write(`STALE FALSIFIER: "${m.find.slice(0, 60)}" occurs ${count} times in ${m.file}, not once.\n`);
      process.exit(3);
    }
    source = source.replace(find, () => m.replace.replace(/\r\n/gu, '\n'));
  }
  return source;
}

const encodingOf = (options) => (typeof options === 'string' ? options : options?.encoding);
const readFileSync = fs.readFileSync;
fs.readFileSync = function mutatedReadFileSync(file, options) {
  const out = readFileSync.call(this, file, options);
  if (!byPath.size) return out;
  const text = mutateText(file, typeof out === 'string' ? out : out.toString('utf8'));
  return encodingOf(options) ? text : Buffer.from(text, 'utf8');
};
const readFile = fs.promises.readFile;
fs.promises.readFile = async function mutatedReadFile(file, options) {
  const out = await readFile.call(this, file, options);
  if (!byPath.size) return out;
  const text = mutateText(file, typeof out === 'string' ? out : out.toString('utf8'));
  return encodingOf(options) ? text : Buffer.from(text, 'utf8');
};
syncBuiltinESMExports();
