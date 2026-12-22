/**
 * Writes src/data/pipe-dimensions.js from the owner's PipeComponentData tables (docs/ENGINEERING-DATABASE.md). Run by
 * hand, not in CI: the source files stay in that repository.
 *   node scripts/build-pipe-dimensions.mjs <PipeComponentData>/docs/Pipedata/Database/Piwt <PipeComponentData commit>
 * Only the outside diameter and wall (mm) are taken. A row without a wall (0 in the file) is left out: that schedule is
 * not made in that size. The B36.10M file also lists the S schedules; they are taken from the B36.19M file alone.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [dir, commit] = process.argv.slice(2);
if (!dir || !/^[0-9a-f]{40}$/u.test(commit ?? '')) throw new Error('Give the Piwt folder and the full commit it is at.');
// The two files write a half size differently: 1+1/4 and 11/4, 0+1/2 and 1/2.
const FRACTIONS = { '11/4': '1 1/4', '11/2': '1 1/2', '21/2': '2 1/2', '31/2': '3 1/2' };
const size = (s) => FRACTIONS[s] ?? s.replace(/^0\+/u, '').replace('+', ' ');
const cells = (line) => [...line.matchAll(/("([^"]*)"|[^,]*)(,|$)/gu)].map((m) => m[2] ?? m[1]);

function read(file, column) {
  const bytes = fs.readFileSync(path.join(dir, file));
  const rows = bytes.toString('utf8').split(/\r?\n/u).map(cells).filter((r) => /^\d/u.test(r[0]));
  const sizes = new Map();
  let without = 0;
  for (const r of rows) {
    const names = column.names.map((i) => r[i]).filter((x) => x && x !== '.');
    if (column.skip?.(names)) continue;
    const [od, wall] = [Number(r[column.od]), Number(r[column.wall])];
    if (!(wall > 0)) { without += 1; continue; }
    const nps = size(r[0]);
    const entry = sizes.get(nps) ?? { nps, dn: Number(r[column.dn]), od, walls: [] };
    if (entry.od !== od) throw new Error(`${file}: NPS ${nps} has two diameters, ${entry.od} and ${od}`);
    if (entry.walls.some(([, w]) => w === wall)) throw new Error(`${file}: NPS ${nps} lists ${wall} mm twice`);
    entry.walls.push([names.reverse().join('/'), wall]);
    sizes.set(nps, entry);
  }
  return { sizes: [...sizes.values()], without, sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
}
const m10 = read('B36-10 2004.csv', { names: [4, 5], dn: 6, od: 7, wall: 8, skip: (names) => names.some((x) => /^\d+S$/u.test(x)) });
const m19 = read('B36-19 2004.csv', { names: [4], dn: 5, od: 6, wall: 7 });

const table = (t, standard, file) => `{
    standard: '${standard}', edition: '2004', table: 'pipe dimension table',
    from: { repository: 'PipeComponentData', commit: '${commit}', file: 'docs/Pipedata/Database/Piwt/${file}', sha256: '${t.sha256}' },
    sizes: [
${t.sizes.map((s) => `      ['${s.nps}', ${s.dn}, ${s.od}, [${s.walls.map(([n, w]) => `['${n}', ${w}]`).join(', ')}]],`).join('\n')}
    ],
  }`;
fs.writeFileSync('src/data/pipe-dimensions.js', `/**
 * Pipe outside diameters and nominal walls (mm): ASME B36.10M-2004 and B36.19M-2004, from the owner's PipeComponentData
 * tables (source and edition confirmed by the owner, 2026-12-22). Written by scripts/build-pipe-dimensions.mjs: do not
 * edit by hand. The files do not print the standards' table number, so none is claimed.
 * Each size: [NPS, DN, outside diameter, [[schedule, wall], ...]]; a wall the standard lists without a schedule has ''.
 */
const freeze = (o) => { if (o && typeof o === 'object') { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };

export const PIPE_DIMENSIONS = freeze({
  'B36.10M': ${table(m10, 'ASME B36.10M', 'B36-10 2004.csv')},
  'B36.19M': ${table(m19, 'ASME B36.19M', 'B36-19 2004.csv')},
});
`);
const count = (t) => t.sizes.reduce((n, s) => n + s.walls.length, 0);
console.log(`B36.10M ${m10.sizes.length} sizes, ${count(m10)} walls (${m10.without} left out); B36.19M ${m19.sizes.length} sizes, ${count(m19)} walls (${m19.without} left out)`);
