/**
 * Falsifiers for scripts/lafea-modeller-fe-whole-pipe-check.mjs (roadmap 2.3). Each breaks the local shell FE's whole-host
 * mesh, load direction, ends check or limits in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const at = (file) => `src/app/modeller/${file}.js`;
const covers = ['ADV-MOD-2.3'];
const one = (name, file, find, replace) => ({ name, covers, mutations: [{ file: at(file), find, replace }] });
const HOST = 'physical-shell-host';
const LIMITS = 'physical-shell-categories';

export const CHECK = 'scripts/lafea-modeller-fe-whole-pipe-check.mjs';
export const FALSIFIERS = [
  one('the back of the pipe left open', HOST, 'grid(i + 1, j), grid(i + 1, j + 1)', 'grid(Math.min(i + 1, around - 1), j), grid(Math.min(i + 1, around - 1), j + 1)'),
  one('the attachment\'s roll left out where the rings meet the grid', HOST, 'rectangle[(((i + first) % n) + n) % n]', 'rectangle[i % n]'),
  one('round the host the wrong way', HOST, 'placement.azimuth + (sense * s * 180)', 'placement.azimuth - (sense * s * 180)'),
  one('one end left free', HOST, 'cutNodes: [0, vLines.length - 1]', 'cutNodes: [0]'),
  one('the host clamped at the patch again', HOST, '    cutNodes: [0, vLines.length - 1].flatMap((j) => Array.from({ length: around }, (_, i) => grid(i, j))),\n', ''),
  one('the straight pipe beyond the ends left out', HOST, 'start: drawn.start + beyond.start, end: drawn.end + beyond.end', 'start: drawn.start, end: drawn.end'),
  one('an elbow\'s outer length not counted', HOST, "Math.hypot(...here.origin.slice(0, 2)) / host.path.radius", '1'),
  one('an attachment too near an end meshed anyway', HOST, 'if (!(halfV < Math.min(toStart, toEnd)))', 'if (false)'),
  one('the typed load put on the attachment as it is', 'physical-shell-build', 'global:onAttachment(plan.load.global)', 'global:plan.load.global'),
  one('the moments not reversed', 'local-loads', "[k,global[k]===0?0:-global[k]]", "[k,global[k]===0?0:k[0]==='M'?global[k]:-global[k]]"),
  one('the ends moved by half', 'physical-shell-study', 'start: start + 2 * straight, end: end + 2 * straight', 'start: start / 2 + 2 * straight, end: end / 2 + 2 * straight'),
  one('a result that moves with the ends confirmed', LIMITS, 'return m.ok ? mesh :', 'return m ? mesh :'),
  one('ends that were not checked taken as far enough', LIMITS, "if (!again) return { verdict: 'NOT_JUDGED'", "if (!again) return { verdict: 'PASS'"),
  one('a mesh that was not judged confirmed by its ends', LIMITS, "if (mesh?.verdict !== 'PASS') return mesh;", "if (!mesh) return { verdict: 'PASS' };"),
  one('the pressure left out of the sections', LIMITS, '[p.circumferential, p.longitudinal, 0]', '[0, 0, 0]'),
  one('a straight pipe\'s pressure stress used on an elbow', LIMITS, "if (pressure > 0 && host.path.kind !== 'line-path')", 'if (false)'),
  one('a nozzle classed as a welded attachment', LIMITS, "intent === 'penetrating' ? 'NOZZLE_SHELL' : 'WELDED_ATTACHMENT'", "'WELDED_ATTACHMENT'"),
  one('a negative length beyond the ends taken', 'physical-shell', 'Number.isFinite(beyondEnds)&&beyondEnds>=0', 'Number.isFinite(beyondEnds)'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
