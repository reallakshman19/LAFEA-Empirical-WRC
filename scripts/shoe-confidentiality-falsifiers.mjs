/**
 * Decision 25, batch 1: falsifiers for scripts/shoe-confidentiality-check.mjs (SHOE-B1-AC1). Each weakens the guard in
 * memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const GUARD = 'scripts/shoe-confidentiality-check.mjs';

export const CHECK = GUARD;
export const FALSIFIERS = [
  { name: 'the scan never matches anything', covers: ['SHOE-B1-AC1'],
    mutations: [{ file: GUARD, find: 'if (piece && hashes.has(hash(piece)))', replace: 'if (piece && false)' }] },
  { name: 'the workbook rule dropped from .gitignore', covers: ['SHOE-B1-AC1'],
    mutations: [{ file: '.gitignore', find: 'validation/*.xlsx\n', replace: '' }] },
  { name: 'words compared without lower-casing', covers: ['SHOE-B1-AC1'],
    mutations: [{ file: GUARD, find: 'String(text).toLowerCase().split', replace: 'String(text).split' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
