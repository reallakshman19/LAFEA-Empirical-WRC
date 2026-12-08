/**
 * Modelling tool step C2: falsifiers for scripts/wrc-sketch-adapter-contract-check.mjs. Each breaks a rule of the
 * adapter contract, the renderer or the WRC adapter in memory; the check must fail (scripts/lib/falsify.mjs).
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const CONTRACT = 'src/app/sketch/adapter-contract.js';
const WRC = 'src/app/wrc/vessel-sketch.js';
const off = (find) => ({ file: CONTRACT, find, replace: 'if (false)' });

export const CHECK = 'scripts/wrc-sketch-adapter-contract-check.mjs';
export const FALSIFIERS = [
  { name: 'an invalid scene passes', covers: ['C2-AC1'], mutations: [{ file: CONTRACT, find: 'for (const p of validateScene(scene)) problems.push(`${at}: ${p}`);', replace: '' }] },
  { name: 'a field the adapter does not list passes', covers: ['C2-AC2'], mutations: [{ file: CONTRACT, find: 'if (!def) { problems.push(`${at}: ${item.id} edits ${field}, which the adapter does not list`); continue; }', replace: 'if (!def) continue;' }] },
  { name: 'a field listed but never drawn passes', covers: ['C2-AC2'], mutations: [off('if (!drawnAnywhere.has(field))')] },
  { name: 'a value that is not a number passes', covers: ['C2-AC3'], mutations: [off('else if (!Number.isFinite(Number(shown)))')] },
  { name: 'the WRC adapter shows lengths in mm in US', covers: ['C2-AC3'], mutations: [{ file: WRC, find: "toDisplay('length', stored, unitSystem(c))", replace: 'Number(stored)' }] },
  { name: 'a scene() that changes the model passes', covers: ['C2-AC4'], mutations: [off('if (json(model) !== before)')] },
  { name: 'a scene() that differs the second time passes', covers: ['C2-AC5'], mutations: [off('if (json(again) !== json(scene))')] },
  { name: 'a read-only adapter may have commit', covers: ['C2-AC6'], mutations: [{ file: CONTRACT, find: 'if (a.commit !== undefined) problems.push', replace: 'if (false) problems.push' }] },
  { name: 'a read-only scene may edit fields', covers: ['C2-AC6'], mutations: [off('if (a.readOnly && (item.field || item.move))')] },
  { name: 'a snapshot that holds the selection passes', covers: ['C2-AC7'], mutations: [off('if (a.snapshot(a.selected(model, id)) !== snap)')] },
  { name: 'the WRC snapshot keeps the load case', covers: ['C2-AC7'], mutations: [{ file: WRC, find: '        delete copy.activeCase;\n', replace: '' }] },
  { name: 'a CSS variable in print passes', covers: ['C2-AC8'], mutations: [off('if (/var\\(--/u.test(print))')] },
  { name: 'the renderer keeps the editing hooks in print', covers: ['C2-AC8'], mutations: [{ file: 'src/app/sketch/render-svg.js', find: "on: interactive && theme === 'screen',", replace: 'on: interactive,' }] },
  { name: 'the WRC commit does not fire input', covers: [], mutations: [{ file: WRC, find: "box.dispatchEvent(new Event('input', { bubbles: true }));", replace: '' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
