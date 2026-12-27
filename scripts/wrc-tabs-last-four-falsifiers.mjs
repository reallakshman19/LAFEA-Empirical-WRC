/** Falsifiers for scripts/wrc-tabs-last-four-check.mjs (docs/TABS-2-TO-7-REVIEW.md, section 4): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const one = (name, file, find, replace) => ({ name, covers: ['WRC-TABS-LAST-FOUR'], mutations: [{ file: `src/app/${file}`, find, replace }] });

export const CHECK = 'scripts/wrc-tabs-last-four-check.mjs';
export const FALSIFIERS = [
  one('Undo redoes', 'ui-kit/undo.js', 'undo: () => go(history.undo())', 'undo: () => go(history.redo())'),
  one('the buttons are never marked', 'ui-kit/undo.js', "button('undo').disabled = !history.canUndo;", "button('undo').disabled = false;"),
  one('each keystroke is a step', 'ui-kit/undo.js', 'history.record(JSON.stringify(now), key);', 'history.record(JSON.stringify(now), null);'),
  one('leaving a box does not end its step', 'ui-kit/undo.js', "host.addEventListener('focusout', () => history.seal());", ''),
  one('the keys do nothing in the case\'s own boxes', 'ui-kit/undo.js', 'if (!event.target.matches(`[${attr}]`) ||', 'if (event.target.matches(`[${attr}]`) ||'),
  one('the keys act in a box that is no part of the case', 'ui-kit/undo.js', 'if (!event.target.matches(`[${attr}]`) ||', 'if (!event.target.matches(`input`) ||'),
  one('one press in a list goes two steps', 'ui-kit/undo.js', '    event.preventDefault();\n', ''),
  one('the keys do nothing outside a box', 'ui-kit/undo.js', '  bindUndoKeys(host.ownerDocument, host, steps);\n', ''),
  one('Shift does not turn undo into redo', 'ui-kit/undo.js', "if (key === 'y' || event.shiftKey)", "if (key === 'y')"),
  one('the modeller\'s case cannot be undone', 'ui-kit/undo.js', 'createHistory(JSON.stringify(before ?? start))', 'createHistory(JSON.stringify(start))'),
  one('a tab taken off the page is still changed', 'ui-kit/undo.js', "if (text !== null && button('undo'))", 'if (text !== null)'),
  one('a list is taken for a box that is typed in', 'ui-kit/undo.js', "el.tagName !== 'SELECT' && ", ''),
  one('a tab without the buttons', 'skirt/skirt-panel.js', 'actions: [...UNDO_ACTIONS, {', 'actions: [{'),
  one('"Start again" is no step', 'barepipe/barepipe-panel.js', "else if (act === 'reset') commit(", "else if (act === 'reset') show("),
  one('an opened project is no step', 'extpressure/extpressure-panel.js', 'setCase(c) { commit(normalizeExtPressureCase(c)); }', 'setCase(c) { show(normalizeExtPressureCase(c)); }'),
  one('typed loads are replaced', 'shoe/shoe-standard.js', 'cases: kept ? state.cases : f.cases', 'cases: f.cases'),
  one('the example\'s loads are taken for typed ones', 'shoe/shoe-standard.js', 'if (sameCases(state.cases, DEFAULT_SHOE_CASE.cases)) return false;', ''),
  one('a table\'s own loads are taken for typed ones', 'shoe/shoe-standard.js', 'if (!Number.isInteger(was.cases)) return true;', 'if (was) return true;'),
  one('a standard size\'s loads are taken for typed ones', 'shoe/shoe-standard.js', '![filled, ...standards].some(', '![filled].some('),
  one('kept without being asked', 'shoe/shoe-standard.js', 'const kept = keepLoads && ownLoadCases(state);', 'const kept = ownLoadCases(state);'),
  one('the source claims the kept loads', 'shoe/shoe-standard.js', "!kept || !/^cases", "true || !/^cases"),
  one('the source does not say whose loads they are', 'shoe/shoe-standard.js', "...(kept ? { cases: 'Your own, kept when the shoe was filled in' } : {})", ''),
  one('a size brings its loads all the same', 'shoe/shoe-standard.js', '...(ownLoads ? {} : {', '...(false ? {} : {'),
  one('a note on loads that are not used', 'shoe/shoe-standard.js', 'notes: kept ? std.notes.filter((n) => !ofTableLoads(n)) : std.notes', 'notes: std.notes'),
  one('the trunnion\'s impossible pad runs', 'trunnion/trunnion-compare.js', '...trunnionProblems(kelloggInput(c)), ', ''),
  one('the trunnion\'s pad runs round the pipe', 'trunnion/trunnion-compare.js', '...(tooFar ? [tooFar] : [])', ''),
  one('the trunnion waits for its loads', 'trunnion/trunnion-compare.js', '...(c.pad.on ? TRUNNION_FIELDS.pad : [])]', '...(c.pad.on ? TRUNNION_FIELDS.pad : []), ...TRUNNION_FIELDS.loads]'),
  one('the comparison runs on an impossible pad', 'trunnion/trunnion-joint.js', 'const out = feWaitsFor(c);', 'const out = [];'),
  one('the skirt runs on a blank', 'skirt/skirt-needs.js', 'if (missing.length) return [inputRequiredText(missing)];', ''),
  one('the skirt runs on what the FE refuses', 'skirt/skirt-needs.js', 'catch (error) { return [error.message]; }', 'catch { return []; }'),
  one('the skirt runs on what the hand check refuses', 'skirt/skirt-needs.js', 'return hand.ok ? [] : hand.reasons;', 'return [];'),
  one('the button stays on', 'ui-kit/field-view.js', 'button.disabled = running || problems.length > 0;', 'button.disabled = running;'),
  one('the reason is not shown', 'ui-kit/field-view.js', 'line.hidden = problems.length === 0;', 'line.hidden = true;'),
  one('external pressure does not wait', 'extpressure/extpressure-panel.js', 'problems: result.ok ? [] : result.problems });', 'problems: [] });'),
  one('the comparison does not wait', 'trunnion/trunnion-joint-panel.js', '  waits: true,\n', ''),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
