/**
 * Phase 6 (PL-10): the project file (src/app/project/project-file.js).
 *  1. Save → open gives back the same inputs: the vessel exactly (as normalised), the plate inputs exactly, and
 *     the WRC 537 results recompute to the same numbers.
 *  2. Files saved before projects still open: the frozen vessel file and the frozen pre-canvas case file
 *     (validation/project/); they fill the WRC side only and leave the plate form alone.
 *  3. Bad files are refused with a plain message: a newer project version, an unknown file, a project without its
 *     WRC section, an unreadable LAFEA section. Unknown plate keys are dropped.
 *  4. Decision 13: the two sections are separate; the WRC section is exactly a vessel file.
 *  5. Plate comparison (a result belongs to these inputs) and file names.
 *  6. Phase 8.3: plane strain round-trips; a plate saved before 8.3 (no formulation) is plane stress.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PLATE_SECTION_SCHEMA, PROJECT_SCHEMA, buildProject, cleanPlate, projectFileName, readProject, samePlate,
} from '../src/app/project/project-file.js';
import {
  CASE_SCHEMA, EXAMPLE_VESSELS, VESSEL_SCHEMA, checkVessel, normalizeVessel, vesselFile, vesselFromCase,
} from '../src/app/wrc/vessel-model.js';
import { DEFAULT_CASE } from '../src/app/wrc/wrc-calc.js';

let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const plate = {
  title: 'Bracket, plate with a hole', units: 'US', shape: 'HOLE', length: 400, height: 200, thickness: 10, holeDiameter: 20,
  elasticModulus: 200000, poissonRatio: 0.3, meshSize: 40, probe: null,
  edges: { LEFT: { support: 'FIXED', normal: 0, shear: 0 }, RIGHT: { support: 'FREE', normal: 100, shear: 0 }, BOTTOM: { support: 'FREE', normal: 0, shear: 0 }, TOP: { support: 'FREE', normal: 0, shear: 0 } },
};
const governing = (v) => checkVessel(v).rows.map((r) => (r.governing ? [r.governing.stressIntensity, r.governing.location, r.governing.name] : null));
const readJson = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

ok('save → open gives back the same vessel and plate inputs, and the same WRC 537 results', () => {
  for (const key of Object.keys(EXAMPLE_VESSELS)) {
    const vessel = normalizeVessel(EXAMPLE_VESSELS[key]);
    const saved = JSON.parse(JSON.stringify(buildProject({ vessel, plate, savedAt: new Date('2026-11-30T00:00:00Z'), appVersion: 'test' })));
    assert.equal(saved.schema, PROJECT_SCHEMA);
    assert.equal(saved.savedAt, '2026-11-30T00:00:00.000Z');
    const read = readProject(saved);
    assert.equal(read.kind, 'PROJECT');
    assert.equal(read.hasPlateSection, true);
    assert.deepEqual(read.vessel, vessel, key);
    assert.deepEqual(read.plate, plate);
    assert.deepEqual(governing(read.vessel), governing(vessel), `${key}: results`);
    assert.ok(governing(vessel).some(Boolean), `${key}: something is calculated`);
  }
  const none = readProject(JSON.parse(JSON.stringify(buildProject({ vessel: normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL) }))));
  assert.equal(none.plate, null);
  assert.equal(none.hasPlateSection, true, 'a project without a plate clears the plate form');
});

ok('older files open: the frozen vessel file and the frozen pre-canvas WRC case file', () => {
  const vesselRaw = readJson('validation/project/sample-v1.vessel.json');
  assert.equal(vesselRaw.schema, VESSEL_SCHEMA);
  const v = readProject(vesselRaw);
  assert.equal(v.kind, 'VESSEL');
  assert.equal(v.hasPlateSection, false, 'a vessel file leaves the plate form alone');
  assert.equal(v.vessel.attachments.length, 3);
  assert.deepEqual(v.vessel, normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG));
  const caseRaw = readJson('validation/project/sample-v1.wrc.json');
  assert.equal(caseRaw.schema, CASE_SCHEMA);
  const c = readProject(caseRaw);
  assert.equal(c.kind, 'VESSEL');
  assert.equal(c.vessel.attachments.length, 1);
  assert.deepEqual(c.vessel, vesselFromCase(DEFAULT_CASE));
});

ok('bad files are refused with a plain message; unknown plate keys are dropped', () => {
  const vessel = normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL);
  const good = JSON.parse(JSON.stringify(buildProject({ vessel, plate })));
  assert.throws(() => readProject({ ...good, schema: 'lafea-emp-app/project/v2' }), /saved by a newer version/u);
  assert.throws(() => readProject({ schema: 'something-else' }), /not a project, vessel or WRC case file/u);
  assert.throws(() => readProject([1, 2]), /not a project, vessel or WRC case file/u);
  assert.throws(() => readProject({ ...good, wrc: null }), /no WRC section/u);
  assert.throws(() => readProject({ ...good, wrc: { schema: 'x' } }), /WRC section cannot be read/u);
  assert.throws(() => readProject({ ...good, lafea: { schema: 'x', plate } }), /LAFEA section cannot be read/u);
  assert.throws(() => readProject({ ...good, lafea: { schema: PLATE_SECTION_SCHEMA, plate: 'x' } }), /LAFEA section cannot be read/u);
  const extra = readProject({ ...good, lafea: { schema: PLATE_SECTION_SCHEMA, plate: { ...plate, script: '<x>', __proto__x: 1 } } });
  assert.deepEqual(Object.keys(extra.plate).sort(), Object.keys(plate).sort());
  assert.throws(() => cleanPlate(null), /must be an object/u);
});

ok('decision 13: two separate sections, and the WRC section is exactly a vessel file', () => {
  const vessel = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
  const project = buildProject({ vessel, plate });
  assert.deepEqual(Object.keys(project), ['schema', 'savedAt', 'appVersion', 'wrc', 'lafea']);
  assert.deepEqual(project.wrc, vesselFile(vessel));
  assert.deepEqual(Object.keys(project.lafea), ['schema', 'plate']);
  assert.equal(JSON.stringify(project.wrc).includes('meshSize'), false, 'no plate input in the WRC section');
  assert.equal(JSON.stringify(project.lafea).includes('shellOutsideDiameter'), false, 'no vessel input in the LAFEA section');
});

ok('plate comparison and file names', () => {
  assert.equal(samePlate(plate, JSON.parse(JSON.stringify(plate))), true);
  assert.equal(samePlate(plate, { ...plate, length: '400' }), true, 'a number typed as text is the same number');
  assert.equal(samePlate(plate, { ...plate, length: 401 }), false);
  assert.equal(samePlate(plate, { ...plate, edges: { ...plate.edges, RIGHT: { support: 'FREE', normal: 90, shear: 0 } } }), false);
  assert.equal(projectFileName('Reactor feed, V-101'), 'reactor-feed-v-101.lafea-project.json');
  assert.equal(projectFileName(''), 'project.lafea-project.json');
});

ok('Phase 8.3: plane strain is saved and opened; an older plate is plane stress', () => {
  const strain = { ...plate, formulation: 'PLANE_STRAIN' };
  const read = readProject(JSON.parse(JSON.stringify(buildProject({ vessel: normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL), plate: strain }))));
  assert.deepEqual(read.plate, strain, 'the formulation round-trips');
  assert.equal(Object.hasOwn(plate, 'formulation'), false, 'the plate above is as saved before 8.3');
  assert.equal(samePlate(plate, { ...plate, formulation: 'PLANE_STRESS' }), true, 'no formulation means plane stress');
  assert.equal(samePlate(plate, strain), false);
  assert.equal(samePlate(strain, { ...strain }), true);
});

console.log(`wrc project file: ${passed} checks passed`);
