/**
 * The LAFEA plate's material (docs/ENGINEERING-DATABASE.md): a material and a metal temperature fill E and Poisson's
 * ratio from ASME II-D 2023, each with its table and page. E is an elastic property at that temperature only: the plate
 * form works out no thermal stress. Both choices are optional, so E and ν can still be typed.
 *
 * Pure: no DOM, and no import of the plate model or the FE core, so the project report can use it.
 */
import { elasticModulus, materialNote, physicalMaterialOptions, poissonsRatio, withMaterialFilled } from '../../data/material-choice.js';
import { MATERIALS } from '../../data/physical-properties.js';
import { fieldStates, isBlank } from '../ui-kit/fields.js';
import { roundSig, toDisplay, unitSystem } from '../wrc/wrc-units.js';

/** The Kt example's E (MPa) and ν: round values for steel, not from a code table. */
export const PLATE_EXAMPLE_MATERIAL = Object.freeze({ elasticModulus: 200000, poissonRatio: 0.3 });
export const plateMaterialOptions = physicalMaterialOptions;

/** The two choices in the plate's inputs. A plate saved before them has none. */
export const plateMaterialChoice = (raw) => ({
  material: Object.hasOwn(MATERIALS, raw.material ?? '') ? raw.material : '',
  temperature: isBlank(raw.temperature) ? null : Number(raw.temperature),
});

/** What II-D gives for the plate's material, by input; none when no material is chosen. */
const answers = (p) => (isBlank(p.material) ? {} : {
  elasticModulus: elasticModulus(p.material, p.temperature),
  poissonRatio: poissonsRatio(p.material),
});

/** The plate after one input changed: a new material fills E and ν; a new temperature fills E again unless it was typed. */
export const withPlateMaterial = (before, after, changed) => withMaterialFilled(before, after, changed, 'material', answers);

/** Where the material inputs came from, by input: { state, text }, in the plate's display units. */
export function plateMaterialStates(p) {
  const u = unitSystem(p);
  const found = answers(p);
  const kind = { elasticModulus: 'stress', temperature: 'temperature' };
  const shown = (path, v) => (kind[path] && !isBlank(v) ? roundSig(toDisplay(kind[path], v, u), 7) : v);
  const fields = [
    { path: 'material', label: 'Material', kind: 'select', required: false },
    { path: 'temperature', label: 'Metal temperature', required: !isBlank(p.material) },
    { path: 'elasticModulus', label: 'Young\'s modulus E', unit: u.stress },
    { path: 'poissonRatio', label: 'Poisson\'s ratio ν' },
  ];
  return fieldStates(fields, Object.fromEntries(fields.map(({ path }) => [path, shown(path, p[path])])), {
    database: (path) => (found[path]?.ok ? { ...found[path], value: shown(path, found[path].value) } : null),
    example: (path) => shown(path, PLATE_EXAMPLE_MATERIAL[path]),
    exampleName: 'a round value for steel',
    note: (path) => (path === 'material' ? materialNote(found, 'E and ν') : ''),
  });
}
