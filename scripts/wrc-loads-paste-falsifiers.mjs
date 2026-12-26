/**
 * Step L1 (decision 24): falsifiers for scripts/wrc-loads-paste-check.mjs. Each breaks the paste in memory
 * (scripts/lib/falsify.mjs); the check must fail. The criteria (HANDOVER §3.3zm):
 *  L1-AC1 CAESAR II global loads pasted give its own WRC loads; L1-AC2 units; L1-AC3 names matched, cases replaced
 *  or added; L1-AC4 load types; L1-AC5 every refusal, with nothing to apply.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const PASTE = 'src/app/wrc/loads-paste.js';
const VESSEL = 'src/app/wrc/vessel-model.js';

export const CHECK = 'scripts/wrc-loads-paste-check.mjs';
export const FALSIFIERS = [
  {
    name: 'Fx and Fy read the wrong way round', covers: ['L1-AC1'],
    mutations: [{ file: PASTE, find: "fx: 'Fx', fy: 'Fy',", replace: "fx: 'Fy', fy: 'Fx'," }],
  },
  {
    name: 'a unit in a header is ignored', covers: ['L1-AC2'],
    mutations: [{ file: PASTE, find: 'unitOf.get(k) ?? (force ? forceUnit : momentUnit)', replace: '(force ? forceUnit : momentUnit)' }],
  },
  {
    name: 'loads not put into the attachment units', covers: ['L1-AC2'],
    mutations: [{ file: PASTE, find: 'roundSig(value * from / to, 12)', replace: 'roundSig(value * from, 12)' }],
  },
  {
    name: 'names matched letter case and all', covers: ['L1-AC3'],
    mutations: [{ file: PASTE, find: 'String(a).trim().toLowerCase() === String(b).trim().toLowerCase()', replace: 'String(a).trim() === String(b).trim()' }],
  },
  {
    name: 'a CAESAR II tag in the name is ignored', covers: ['L1-AC4'],
    mutations: [{ file: PASTE, find: 'const tag = CAESAR_TAG.exec(row.caseName)?.[1]?.toLowerCase();', replace: 'const tag = null;' }],
  },
  {
    name: 'a blank Type cell keeps the old type', covers: ['L1-AC4'],
    mutations: [{ file: PASTE, find: "else if (t.from === 'column') delete lc.loadType;", replace: 'else if (false) delete lc.loadType;' }],
  },
  {
    name: 'an unknown attachment lands on the first one', covers: ['L1-AC5'],
    mutations: [{ file: PASTE, find: 'const index = next.attachments.findIndex((a) => sameName(a.attachmentName, row.attachment));', replace: 'const index = Math.max(0, next.attachments.findIndex((a) => sameName(a.attachmentName, row.attachment)));' }],
  },
  {
    name: 'a table with problems can still be applied', covers: ['L1-AC5'],
    mutations: [{ file: PASTE, find: '...(problems.length || !changes.length ? {} : { vessel: next })', replace: '...(!changes.length ? {} : { vessel: next })' }],
  },
  {
    name: 'a blank load cell is read as 0', covers: ['L1-AC5'],
    mutations: [{ file: PASTE, find: "if (cell === '' || !Number.isFinite(value))", replace: 'if (!Number.isFinite(value))' }],
  },
  {
    name: 'a missing load column is not refused', covers: ['L1-AC5'],
    mutations: [{ file: PASTE, find: 'if (missing.length) problems.push(', replace: 'if (false) problems.push(' }],
  },
  {
    name: 'global and WRC loads may be mixed', covers: ['L1-AC5'],
    mutations: [{ file: PASTE, find: 'if (global.length && wrc.length) {', replace: 'if (false) {' }],
  },
  {
    name: 'global loads allowed on a sphere', covers: ['L1-AC5'],
    mutations: [{ file: PASTE, find: "parsed.axes === 'GLOBAL' && sphere", replace: "parsed.axes === 'GLOBAL' && false" }],
  },
  {
    name: 'a 21st load case allowed', covers: ['L1-AC5'],
    mutations: [{ file: PASTE, find: 'attachment.loadCases.length >= MAX_CASES', replace: 'attachment.loadCases.length > MAX_CASES' }],
  },
  {
    name: 'the starting case stays', covers: ['L1-AC3'],
    mutations: [{ file: PASTE, find: 'attachment.loadCases = [];', replace: '' }],
  },
  {
    name: 'any single case is dropped', covers: ['L1-AC3'],
    mutations: [{ file: PASTE, find: '!isUntouchedCase(first, attachment)', replace: 'false' }],
  },
  {
    name: 'a starting case the table names is dropped', covers: ['L1-AC3'],
    mutations: [{ file: PASTE, find: '|| own.some((row) => sameName(row.caseName, first.name))', replace: '' }],
  },
  {
    name: 'dropped on attachments the table does not name', covers: ['L1-AC3'],
    mutations: [{ file: PASTE, find: '!own.length || others.length', replace: 'others.length' }],
  },
  {
    name: 'the first of several cases dropped', covers: ['L1-AC3'],
    mutations: [{ file: PASTE, find: '!own.length || others.length', replace: '!own.length' }],
  },
  {
    name: 'the loads are not looked at', covers: ['L1-AC3'],
    mutations: [{ file: VESSEL, find: 'if (keys.every((k) => lc.loads?.[k] === start(k))) return true;', replace: 'return true;' }],
  },
  {
    name: 'a renamed case is dropped', covers: ['L1-AC3'],
    mutations: [{ file: VESSEL, find: 'lc?.name !== NEW_CASE_NAME || ', replace: '' }],
  },
  {
    name: 'a typed case is dropped', covers: ['L1-AC3'],
    mutations: [{ file: VESSEL, find: ' || loadTypeOf(lc)) return false;', replace: ') return false;' }],
  },
  {
    name: 'a case in global axes is dropped', covers: ['L1-AC3'],
    mutations: [{ file: VESSEL, find: '|| lc.global || loadTypeOf', replace: '|| loadTypeOf' }],
  },
  {
    name: 'another unit system counts as a change', covers: ['L1-AC3'],
    mutations: [{ file: VESSEL, find: '<= 1e-9 * Math.abs(was)', replace: '< 0' }],
  },
  {
    name: 'the new attachment\'s blank case stays', covers: ['L1-AC3'],
    mutations: [{ file: VESSEL, find: "if (keys.every((k) => lc.loads?.[k] === '')) return true;", replace: '' }],
  },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
