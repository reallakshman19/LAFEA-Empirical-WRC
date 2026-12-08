/**
 * Modelling tool step C3: falsifiers for scripts/wrc-sketch-interact-check.mjs. Each puts sketch editing back
 * in the panel or breaks a refusal rule, in memory; the check must fail (scripts/lib/falsify.mjs).
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const PANEL = 'src/app/wrc/wrc-panel.js';
const INTERACT = 'src/app/sketch/interact.js';

export const CHECK = 'scripts/wrc-sketch-interact-check.mjs';
export const FALSIFIERS = [
  {
    name: 'the panel gets its own sketch editor back', covers: ['C3-AC2'],
    mutations: [{ file: PANEL, find: '  sketchUi = mountSketch(', replace: '  function openSketchEditor() { return null; }\n  sketchUi = mountSketch(' }],
  },
  {
    name: 'the panel keeps its own undo snapshot', covers: ['C3-AC2'],
    mutations: [{ file: PANEL, find: 'const snapshot = wrcVesselAdapter.snapshot(vessel);', replace: 'const snapshot = JSON.stringify(vessel);' }],
  },
  {
    name: 'the panel binds its own undo keys', covers: ['C3-AC2'],
    mutations: [{ file: PANEL, find: '  bindUndoKeys(doc, host, { undo: undoStep, redo: redoStep });', replace: "  doc.addEventListener('keydown', (event) => { const key = event.key; if (key !== 'z' && key !== 'y') return; undoStep(); });" }],
  },
  {
    name: 'the number box ignores min', covers: ['C3-AC3'],
    mutations: [{ file: INTERACT, find: 'if (def.min !== undefined && v < def.min)', replace: 'if (false)' }],
  },
  {
    name: 'the number box ignores optional', covers: ['C3-AC3'],
    mutations: [{ file: INTERACT, find: "if (text === '') return def.optional ? '' : 'Enter a number: this one is needed.';", replace: "if (text === '') return '';" }],
  },
  {
    name: 'the number box ignores max', covers: ['C3-AC3'],
    mutations: [{ file: INTERACT, find: 'if (def.max !== undefined && v > def.max)', replace: 'if (false)' }],
  },
  {
    name: 'the WRC fields lose their min', covers: ['C3-AC3'],
    mutations: [{ file: 'src/app/wrc/vessel-sketch.js', find: "kind: field === 'attachmentAngle' ? 'angle' : 'length', min: 0,", replace: "kind: field === 'attachmentAngle' ? 'angle' : 'length'," }],
  },
  {
    name: 'the number box takes its rules from elsewhere', covers: ['C3-AC3'],
    mutations: [{ file: INTERACT, find: 'const def = adapter.fields[field];', replace: 'const def = options.rules?.[field] ?? {};' }],
  },
  {
    name: 'commit does not say whether it wrote', covers: [],
    mutations: [{ file: 'src/app/wrc/vessel-sketch.js', find: "    box.dispatchEvent(new Event('input', { bubbles: true }));\n    return true;", replace: "    box.dispatchEvent(new Event('input', { bubbles: true }));\n    return undefined;" }],
  },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
