/**
 * Modelling tool spec, core step C0: the module hook behind the falsifiers (see falsify.mjs).
 *
 * For each mutation { file, find, replace } (file relative to the repository root), the module at that path is
 * loaded with `find` replaced by `replace`, in memory only: nothing on disk changes. Line endings are compared as
 * \n, so a falsifier written with \n works on a CRLF working copy too.
 *
 * A mutation whose `find` does not occur exactly once is stale: the module's first statement exits with code 3
 * (it keeps its exports, so it still links), so a falsifier can never pass because it did not apply.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let byUrl = new Map();
const key = (href) => (process.platform === 'win32' ? href.toLowerCase() : href);

export function initialize({ mutations = [], root = process.cwd() } = {}) {
  byUrl = new Map();
  for (const m of mutations) {
    const href = key(pathToFileURL(path.resolve(root, m.file)).href);
    byUrl.set(href, [...(byUrl.get(href) ?? []), m]);
  }
}

export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  const list = byUrl.get(key(url));
  if (!list || result.source == null) return result;
  let source = (typeof result.source === 'string' ? result.source : Buffer.from(result.source).toString('utf8')).replace(/\r\n/gu, '\n');
  for (const m of list) {
    const find = m.find.replace(/\r\n/gu, '\n');
    const count = source.split(find).length - 1;
    if (count !== 1) {
      const why = JSON.stringify(`STALE FALSIFIER: "${m.find.slice(0, 60)}" occurs ${count} times in ${m.file}, not once.`);
      // The module keeps its own exports, so it still links; its first statement ends the run with code 3.
      return { ...result, source: `process.stderr.write(${why} + '\\n'); process.exit(3);\n${source}` };
    }
    source = source.replace(find, () => m.replace.replace(/\r\n/gu, '\n'));
  }
  return { ...result, source };
}
