/**
 * Weld neck flange NPS 18 Class 300 (Advanced_Analysis). That repository has its own CalculiX check, run by hand on
 * 17 Dec 2026: scripts/flange-axisymmetric-calculix-crosscheck.mjs (same mesh, CAX8, CalculiX's own pressure loads).
 * This runs it as it is and reads its tables. Needs a checkout: FLANGE_DIR. That script exits 0 with NOT_RUN when
 * CalculiX is missing, so here anything but a full set of numbers is an error.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const SCRIPT = 'scripts/flange-axisymmetric-calculix-crosscheck.mjs';
const CASES = [['BOLT_UP', 'Bolt-up'], ['OPERATING', 'Operating']];
const READ = [
  ['SH large end (sigma_z), outer side', 'hub stress SH at its large end, outside', 'MPa'],
  ['SR at hub OD (sigma_r), face side', 'ring stress SR at the hub, face side', 'MPa'],
  ['ST at bore (sigma_theta), face side', 'hoop stress ST at the bore, face side', 'MPa'],
  ['ring rotation (deg)', 'ring rotation', '°'],
];

export const title = 'Flange: weld neck NPS 18 Class 300';
export const quantities = CASES.flatMap(([id, label]) => READ.map(([key, name, unit]) => ({ id: `${id}:${key}`, quantity: `${label}: ${name}`, unit })));

/** For the results page. The flange's sizes are pinned in Advanced_Analysis, not copied here. */
export const about = {
  compares: 'The flange ring, hub and pipe stub as a body of revolution, under bolt-up and under operating loads: the ASME hub, ring and bore stresses and the ring\'s turn. Both codes solve the same mesh.',
  inputs: [{ label: 'Flange', value: 'WN-RF-NPS18-CL300', unit: '', source: 'Advanced_Analysis, its pinned ASME B16.5 rows' }, { label: 'Pipe bore', value: 'Schedule STD', unit: '', source: 'Advanced_Analysis, its pinned pipe rows' },
    { label: 'Test pressure', value: 1, unit: 'MPa', source: 'flange-axisymmetric-calculix-crosscheck.mjs' }, { label: 'Test bolt load', value: 'pressure × area inside the gasket\'s outside diameter', unit: '', source: 'flange-axisymmetric-calculix-crosscheck.mjs' }],
  sketch: { kind: 'flange' },
};

/** Both codes' numbers come from the one script. */
export function both() {
  const dir = process.env.FLANGE_DIR;
  if (!dir || !existsSync(join(dir, SCRIPT))) throw new Error(`FLANGE_DIR is not an Advanced_Analysis checkout with ${SCRIPT}.`);
  const run = spawnSync(process.execPath, [SCRIPT, '--flange', 'WN-RF-NPS18-CL300'], { cwd: dir, encoding: 'utf8', timeout: 600000 });
  if (run.status !== 0 || !/All CalculiX flange cross-check cases passed\./.test(run.stdout)) throw new Error(`The flange check did not pass: ${`${run.stdout}${run.stderr}`.trim().split('\n').at(-1)}`);
  return parseFlange(run.stdout);
}

export function parseFlange(text) {
  const app = {}; const calculix = {};
  let current = null;
  for (const line of text.split('\n')) {
    const head = line.match(/^WN-RF-NPS18-CL300 (\w+):/);
    if (head) [, current] = head;
    const cells = line.split('│').map((c) => c.trim());
    if (!current || cells.length < 6 || !/^\d+$/.test(cells[1])) continue;
    const key = cells[2].replace(/^'|'$/g, '');
    if (READ.some(([k]) => k === key)) { app[`${current}:${key}`] = Number(cells[3]); calculix[`${current}:${key}`] = Number(cells[4]); }
  }
  return { app, calculix };
}
