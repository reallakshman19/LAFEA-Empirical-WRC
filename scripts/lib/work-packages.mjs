/**
 * Modelling tool spec, core step C0: the work packages (docs/modelling-tool/work-packages.json), the files each
 * may change (wp-scope.mjs), and whether every falsifiable criterion has a falsifier
 * (wrc-sketch-falsifier-coverage-check.mjs). Pure, except loadPackages.
 */
import fs from 'node:fs';

export const PACKAGES_FILE = 'docs/modelling-tool/work-packages.json';

export function loadPackages(file = PACKAGES_FILE) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** A glob as a regular expression: `**` any path, `*` any name part, everything else literal. */
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      re += '.*';
      i += 1;
      if (glob[i + 1] === '/') i += 1;
    } else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+?^${}()|[\]\\]/gu, '\\$&');
  }
  return new RegExp(`^${re}$`, 'u');
}

const matches = (file, globs) => globs.some((g) => globToRegExp(g).test(file));

/** The changed files a package may not touch: outside its `allow` (and the common list), or inside a `deny`. */
export function scopeProblems(changed, pkg, common = { allow: [], deny: [] }) {
  const allow = [...(pkg.allow ?? []), ...(common.allow ?? [])];
  const deny = [...(pkg.deny ?? []), ...(common.deny ?? [])];
  const problems = [];
  for (const raw of changed) {
    const file = raw.replaceAll('\\', '/');
    if (matches(file, deny)) problems.push(`${file}: denied to ${pkg.id}`);
    else if (!matches(file, allow)) problems.push(`${file}: not in ${pkg.id}'s allow list`);
  }
  return problems;
}

/** The falsifier file of a check: scripts/x-check.mjs → scripts/x-falsifiers.mjs; scripts/x.mjs → scripts/x-falsifiers.mjs. */
export function falsifierFileOf(check) {
  return check.replace(/-check\.mjs$/u, '-falsifiers.mjs').replace(/(?<!-falsifiers)\.mjs$/u, '-falsifiers.mjs');
}

/**
 * Problems with the falsifier coverage of every package that is not only planned. `falsifiers` maps a falsifier
 * file to its exports ({ CHECK, FALSIFIERS }), or to null when the file is missing.
 */
export function coverageProblems(data, falsifiers) {
  const problems = [];
  for (const pkg of data.packages) {
    if (pkg.status === 'planned') continue;
    const covered = new Set();
    for (const check of pkg.checks ?? []) {
      const file = falsifierFileOf(check);
      const mod = falsifiers[file];
      if (!mod) { problems.push(`${pkg.id}: ${check} has no falsifier file ${file}`); continue; }
      if (mod.CHECK !== check) problems.push(`${pkg.id}: ${file} falsifies ${mod.CHECK}, not ${check}`);
      if (!Array.isArray(mod.FALSIFIERS) || !mod.FALSIFIERS.length) problems.push(`${pkg.id}: ${file} has no falsifiers`);
      for (const f of mod.FALSIFIERS ?? []) for (const id of [].concat(f.covers ?? [])) covered.add(id);
    }
    for (const c of pkg.criteria ?? []) {
      if (c.falsifiable && !covered.has(c.id)) problems.push(`${pkg.id}: criterion ${c.id} has no falsifier`);
    }
  }
  return problems;
}
