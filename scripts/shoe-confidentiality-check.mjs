/**
 * Decision 25, batch 1 (SHOE-B1-AC1): the owner's shoe workbook stays out of this public repo.
 *
 * 1. Git ignores spreadsheets in validation/, and none is tracked anywhere.
 * 2. No tracked text file holds the workbook's identifying words (its company, the engineers who made it, its calc
 *    number). The words are held here only as SHA-256 hashes, so this check does not publish them: each tracked
 *    file is split into lower-case words, and every word and every pair of neighbouring words is hashed and looked up.
 * 3. The scan finds a canary word planted in a sample, so it is not passing by finding nothing.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const FORBIDDEN = new Set([
  '48223e141af2d3256f5018c7d28dbe475941c17396f1168530eb65582351a45b',
  'c508f431dabedfe88ea6491894d8e3d730027cf069595c423169a36162a14e45',
  'cd93bc82b35cb663971fce839d65c1824119f5bb14330ece0b26ad9c55aad830',
  'db6b9f718a2d03723c932a719129728b25083757537634dc47dca94c69bdb706',
  'ebbe8ec38f8bfb2f33ecbb8fed43f4327f10d091dd0c79a7e274de21c1c6bb8c',
  'f36b2fb91b97dd451bb61c46edecd7d87ab32dde1f91b7139248469bed5f9171',
]);
/** "shoecanarytoken": planted in a sample below to prove the scan finds what it looks for. */
const CANARY = '0cdf92820ea3fdd9c73460eb5a56acfd870ba80ebce28b8425bd939042853735';
const hash = (text) => createHash('sha256').update(text).digest('hex');

/** The hashes in `hashes` that `text` holds, as a word or a pair of neighbouring words. */
export function forbiddenIn(text, hashes) {
  const words = String(text).toLowerCase().split(/[^a-z0-9]+/u).filter(Boolean);
  const found = new Set();
  for (let i = 0; i < words.length; i += 1) {
    for (const piece of [words[i], i + 1 < words.length ? `${words[i]} ${words[i + 1]}` : null]) {
      if (piece && hashes.has(hash(piece))) found.add(hash(piece));
    }
  }
  return [...found];
}

// 1. Ignored and untracked.
const ignore = fs.readFileSync('.gitignore', 'utf8');
for (const rule of ['validation/*.xlsx', 'validation/*.xlsm', 'validation/*.xls']) assert.ok(ignore.split(/\r?\n/u).includes(rule), `.gitignore has ${rule}`);
const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(Boolean);
const sheets = tracked.filter((f) => /\.(xlsx|xlsm|xls)$/iu.test(f));
assert.deepEqual(sheets, [], 'no spreadsheet is tracked');
assert.equal(execFileSync('git', ['check-ignore', 'validation/any-workbook.xlsx'], { encoding: 'utf8' }).trim(), 'validation/any-workbook.xlsx');

// 3. The scan finds the canary (and only it) in a sample.
const canarySet = new Set([...FORBIDDEN, CANARY]);
assert.deepEqual(forbiddenIn('A sample with ShoeCanaryToken, inside words.', canarySet), [CANARY]);
assert.deepEqual(forbiddenIn('A sample with nothing in it.', canarySet), []);

// 2. No tracked text file holds a forbidden word.
let scanned = 0;
const hits = [];
for (const file of tracked) {
  if (/\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|wasm|zip|gz|bin|glb)$/iu.test(file) || !fs.existsSync(file)) continue;
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > 20 * 1024 * 1024) continue;
  const found = forbiddenIn(fs.readFileSync(file, 'utf8'), FORBIDDEN);
  if (found.length) hits.push(file);
  scanned += 1;
}
assert.deepEqual(hits, [], `tracked files hold a word from the owner's private workbook: ${hits.join(', ')}`);
console.log(`PASS shoe-confidentiality: spreadsheets in validation/ are ignored and none is tracked; ${scanned} tracked text files hold none of the workbook's identifying words; the scan finds its canary`);
