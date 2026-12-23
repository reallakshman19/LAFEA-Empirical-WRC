/**
 * Mesh convergence: one quantity of each shell case on three meshes in each code, so that a difference between the codes
 * can be told from a mesh that is too coarse. Writes public/calculix/convergence.json, which the results page plots. Not part of the gate.
 *   node tools/calculix/convergence.mjs [--case nozzle] [--jobs 3]
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FILE = join(HERE, '../../public/calculix/convergence.json');
/**
 * `used`: which mesh is the comparison's own. The app's buckling and shoe solvers are run at the two levels its page offers.
 * Cylinder, app: 193 x 48 (18,528 elements) no longer solves. The core hashes every element's record as one text, the repaired
 * rotation rule makes each record about 5 % longer, and that text passes Node's length limit.
 */
export const STUDY = {
  cylinder: { quantity: 'n8', app: { used: 1, meshes: [{ around: 65, along: 16, only: 8 }, { around: 129, along: 32, only: 8 }, { around: 161, along: 40, only: 8 }] }, calculix: { used: 1, meshes: [{ around: 32, along: 8, only: 8 }, { around: 64, along: 16, only: 8 }, { around: 128, along: 32, only: 8 }] } },
  'buckling-b2': { quantity: 'pressure', app: { used: 1, meshes: [{ level: 0 }, { level: 1 }] }, calculix: { used: 1, meshes: [{ around: 56, along: 8 }, { around: 80, along: 12 }, { around: 120, along: 18 }] } },
  nozzle: { quantity: 'Ml:move', app: { used: 1, meshes: [{ patchDivisions: 12, rings: 7 }, {}, { patchDivisions: 24, rings: 15, maxOuterElement: 200 }] }, calculix: { used: 1, meshes: [{ side: 4, fine: 4, band: 8 }, {}, { side: 10, fine: 2, band: 4 }] } },
  shoe: { quantity: 'WC:move', app: { used: 1, meshes: [{ level: 0 }, { level: 1 }] }, calculix: { used: 1, meshes: [{ mesh: { fine: 0.6, coarse: 0.4, growth: 1.8 } }, {}, { mesh: { fine: 0.2, coarse: 0.18, growth: 1.3 } }] } },
  trunnion: { quantity: 'E1:inPlane', app: { used: 1, meshes: [{ level: 0, only: 'E1' }, { level: 1, only: 'E1' }, { level: 2, only: 'E1' }] }, calculix: { used: 1, meshes: [{ only: 'E1', fine: 0.8, saddle: { side: 3 } }, { only: 'E1' }, { only: 'E1', fine: 0.25, saddle: { side: 10 } }] } },
  branch: { quantity: '13:inPlane', app: { used: 1, meshes: [{ level: 0, only: 13 }, { level: 1, only: 13 }, { level: 2, only: 13 }] }, calculix: { used: 1, meshes: [{ only: 13, fine: 0.8, saddle: { side: 3 } }, { only: 13 }, { only: 13, fine: 0.25, saddle: { side: 10 } }] } },
};

const option = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);

function one(name, side, options, root) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--one', name, side, JSON.stringify(options), root], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('close', (code) => {
      const line = out.split('\n').findLast((l) => l.startsWith('@@'));
      if (code === 0 && line) done(JSON.parse(line.slice(2))); else fail(new Error(`${name} ${side} ${JSON.stringify(options)} stopped with exit ${code}`));
    });
  });
}

async function main() {
  const names = option('--case') ? option('--case').split(',') : Object.keys(STUDY);
  let record = {};
  try { record = JSON.parse(readFileSync(FILE, 'utf8')); } catch { /* first run */ }
  const root = mkdtempSync(join(tmpdir(), 'ccx-convergence-'));
  const rows = names.flatMap((name) => ['app', 'calculix'].flatMap((side) => STUDY[name][side].meshes.map((options, k) => ({ name, side, options, k }))));
  const queue = [...rows].reverse(); // the finest first
  await Promise.all(Array.from({ length: Number(option('--jobs', '3')) }, async () => {
    while (queue.length) {
      const row = queue.shift();
      const start = Date.now();
      Object.assign(row, await one(row.name, row.side, row.options, join(root, `${row.name}-${row.k}`)));
      console.log(`${row.name.padEnd(12)} ${row.side.padEnd(9)} mesh ${row.k + 1}: ${String(row.elements).padStart(6)} elements, ${row.value} (${((Date.now() - start) / 1000).toFixed(0)} s)`);
    }
  }));
  rmSync(root, { recursive: true });
  for (const name of names) {
    const pick = (side) => rows.filter((r) => r.name === name && r.side === side).map(({ elements, value, k }) => ({ elements, value, used: k === STUDY[name][side].used }));
    record[name] = { quantity: STUDY[name].quantity, app: pick('app'), calculix: pick('calculix') };
  }
  writeFileSync(FILE, `${JSON.stringify(record, null, 2)}\n`);
}

if (process.argv[2] === '--one') {
  const [name, side, options, root] = process.argv.slice(3);
  const module = await import(`./cases/${name}.mjs`);
  const values = side === 'app' ? module.app(JSON.parse(options)) : module.calculix(root, JSON.parse(options));
  if (!Number.isFinite(values.elements) || !Number.isFinite(values[STUDY[name].quantity])) throw new Error('No number for this mesh.');
  console.log(`\n@@${JSON.stringify({ elements: values.elements, value: values[STUDY[name].quantity] })}`);
} else await main();
