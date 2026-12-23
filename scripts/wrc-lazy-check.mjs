/**
 * The WRC 537 tab loaded on first use (src/app/wrc/wrc-lazy.js):
 *  L1. it has every method the app calls on the calculator, so none is lost without a word (calls are written `?.()`);
 *  L2. before the screen loads it answers for the vessel only, and once loaded every answer is the screen's own;
 *  L3. a vessel given before the load is the one the screen starts from.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mountWrcLazy, storedVessel } from '../src/app/wrc/wrc-lazy.js';
import { EXAMPLE_VESSELS, normalizeVessel } from '../src/app/wrc/vessel-model.js';

const element = () => ({ dataset: {}, setAttribute() {}, append() {}, addEventListener() {} });
const host = () => ({ ownerDocument: { createElement: element }, replaceChildren() {} });
const ok = (name) => console.log(`PASS ${name}`);

const FILES = ['src/app/main.js', 'src/app/project/project-actions.js'];
const called = new Set(FILES.flatMap((file) => [...fs.readFileSync(file, 'utf8').matchAll(/\b(?:calculator|getCalculator\(\))\??\.(\w+)/gu)].map((m) => m[1])));
assert.ok(['load', 'getVessel', 'setVessel', 'getCurrentFe', 'getVesselFeResults', 'getFeCategories'].every((name) => called.has(name)), `the app's calls were found: ${[...called]}`);
let start = null;
const panel = Object.fromEntries([...called].filter((name) => name !== 'load').map((name) => [name, () => `the screen's ${name}`]));
const lazy = mountWrcLazy(host(), async () => ({ mountWrcCalculator: (_, { vessel }) => { start = vessel; return { ...panel, destroy() {} }; } }));
for (const name of called) assert.equal(typeof lazy[name], 'function', `the lazy tab has ${name}()`);
ok(`L1. the lazy tab has all ${called.size} methods the app calls`);

const getters = [...called].filter((name) => name.startsWith('get'));
assert.deepEqual(lazy.getVessel(), storedVessel());
for (const name of getters.filter((x) => x !== 'getVessel')) assert.equal(lazy[name](), null, `${name}() before the load`);
const given = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
lazy.setVessel(given);
assert.deepEqual(lazy.getVessel(), given);
await lazy.load();
for (const name of getters) assert.equal(lazy[name](), `the screen's ${name}`, `${name}() after the load`);
ok('L2. before the load only the vessel is known; after it every answer is the screen\'s');
assert.deepEqual(start, given);
ok('L3. the screen starts from the vessel given before it loaded');
