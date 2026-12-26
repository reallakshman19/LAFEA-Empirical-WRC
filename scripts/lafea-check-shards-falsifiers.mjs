/** Falsifiers of the check that CI's parallel parts run every node check once. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const SHARD = 'scripts/lib/shard.mjs';
const CI = '.github/workflows/ci.yml';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/lafea-check-shards-check.mjs';
export const FALSIFIERS = [
  one('the first check is in no part', SHARD, 'k % n === i - 1', 'k > 0 && k % n === i - 1'),
  one('every part runs everything', SHARD, 'k % n === i - 1', 'k >= 0'),
  one('a part past the last runs nothing, quietly', SHARD, '!match || i > n', '!match'),
  one('CI leaves out a part', CI, 'part: [1, 2]', 'part: [1]'),
  one('CI passes the wrong number of parts', CI, 'matrix.part }}/2', 'matrix.part }}/3'),
  one('the browser tests may run longer than their job', 'playwright.config.js', '35 * 60_000', '45 * 60_000'),
  one('one part\'s failure stops the other', CI, 'fail-fast: false', 'fail-fast: true'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
