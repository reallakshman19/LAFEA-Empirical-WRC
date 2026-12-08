/**
 * Shared drawing step K1: the shared drawing folder (src/app/sketch/) holds no engine code.
 *
 * Both the WRC side and (from step K3) the LAFEA side draw with it, so it must not be a way for one engine's
 * inputs or results to reach the other (decisions 8 and 13). Checks:
 *  1. every import in src/app/sketch/ is another file in src/app/sketch/ (nothing from wrc/, lafea/,
 *     project/, core/ or npm);
 *  2. svg-kit.js, canvas-snap.js, history.js (step K2), scene.js, render-svg.js, hit.js (step C1) and
 *     adapter-contract.js (step C2) are pure:
 *     no document, window, localStorage or fetch;
 *  3. the WRC sketch draws with the kit and keeps no copy of it (no own dimension, line, text or svg); since
 *     step C1 it builds scenes and draws them with the shared renderer, so it writes no SVG element itself;
 *  4. nothing imports the snapping from its old place, src/app/wrc/canvas-snap.js.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const DIR = 'src/app/sketch';
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.js'));
assert.ok(['svg-kit.js', 'canvas-snap.js', 'history.js'].every((f) => files.includes(f)), 'the kit, the snapping and the undo stack are in the shared folder');

const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/^\s*\/\/.*$/gmu, '');

// 1. Imports stay inside the folder.
for (const f of files) {
  const src = strip(fs.readFileSync(path.join(DIR, f), 'utf8'));
  const specs = [...src.matchAll(/\b(?:import|export)\s[^;]*?\sfrom\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]/gu)]
    .map((m) => m[1] ?? m[2]);
  for (const spec of specs) {
    assert.ok(/^\.\/[\w-]+\.js$/u.test(spec), `${f}: imports only the shared folder, not ${spec}`);
  }
}

// 2. The kit and the snapping are pure; so are the scene, its renderer and hit-testing (step C1).
for (const f of ['svg-kit.js', 'canvas-snap.js', 'history.js', 'scene.js', 'render-svg.js', 'hit.js', 'adapter-contract.js']) {
  const src = strip(fs.readFileSync(path.join(DIR, f), 'utf8'));
  assert.doesNotMatch(src, /\b(?:document|window|localStorage|fetch)\b/u, `${f}: no DOM, storage or network`);
}

// 3. The WRC sketch uses the kit and has no copy of it.
const sketch = strip(fs.readFileSync('src/app/wrc/vessel-sketch.js', 'utf8'));
assert.match(sketch, /from '\.\.\/sketch\/svg-kit\.js'/u, 'vessel-sketch.js draws with the kit');
for (const name of ['dimension', 'line', 'text', 'svg', 'circlePath']) {
  assert.doesNotMatch(sketch, new RegExp(`\\bfunction ${name}\\(`, 'u'), `vessel-sketch.js has no own ${name}()`);
}
assert.doesNotMatch(sketch, /\bconst (?:PALETTES|FONT|ARROW|r2|esc)\b/u, 'vessel-sketch.js has no own colours or helpers');
assert.match(sketch, /from '\.\.\/sketch\/render-svg\.js'/u, 'vessel-sketch.js draws its scenes with the shared renderer');
assert.doesNotMatch(sketch, /<(?:svg|line|rect|ellipse|circle|polygon|path|text|g)[\s>]/u, 'vessel-sketch.js writes no SVG element itself: its views are scenes');

// 4. The old place of the snapping is gone and nothing points to it.
assert.ok(!fs.existsSync('src/app/wrc/canvas-snap.js'), 'src/app/wrc/canvas-snap.js is gone');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const outside = [...walk('src/app'), ...walk('scripts'), ...walk('e2e')]
  .filter((p) => /\.m?js$/u.test(p) && !p.split(path.sep).join('/').startsWith(`${DIR}/`));
for (const f of outside) {
  assert.doesNotMatch(strip(fs.readFileSync(f, 'utf8')), /from ['"][^'"]*wrc\/canvas-snap\.js['"]|from ['"]\.\/canvas-snap\.js['"]/u,
    `${f}: imports the snapping from src/app/sketch/`);
}

console.log(`wrc-sketch-kit-source-guard: ${files.length} shared files import only each other; the kit, snapping and undo stack are pure; the WRC sketch uses the kit. PASS`);
