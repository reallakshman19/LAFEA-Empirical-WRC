/**
 * Modelling tool step C2: the models the WRC adapter (src/app/wrc/vessel-sketch.js, wrcVesselAdapter) is held to
 * the adapter contract on (scripts/wrc-sketch-adapter-contract-check.mjs). Listed in src/app/sketch/adapters.json.
 *
 * Every example vessel and case, with each attachment selected in turn, and the edges the examples do not reach:
 * a corrosion allowance, a lug with a pad (seen from the end, so its width and the pad's are dimensioned), an
 * attachment turned on the shell's face, one with no name, and no cylinder length or position.
 */
import { DEFAULT_CASE, EXAMPLE_CASES } from '../src/app/wrc/wrc-calc.js';
import { EXAMPLE_VESSELS, normalizeVessel, vesselFromCase } from '../src/app/wrc/vessel-model.js';

const fromCase = (c) => normalizeVessel(vesselFromCase(structuredClone(c)));
const vessels = {
  ...Object.fromEntries(Object.entries(EXAMPLE_VESSELS).map(([k, v]) => [k, normalizeVessel(structuredClone(v))])),
  ...Object.fromEntries(Object.entries({ DEFAULT: DEFAULT_CASE, ...EXAMPLE_CASES }).map(([k, c]) => [`CASE_${k}`, fromCase(c)])),
  EDGE_CORROSION: fromCase({ ...DEFAULT_CASE, corrosionAllowance: 3 }),
  EDGE_LUG_WITH_PAD: fromCase({ ...EXAMPLE_CASES.LUG_200X100, attachmentAngle: 0, padLength: 300, padWidth: 200, padThickness: 10 }),
  EDGE_ON_THE_FACE: fromCase({ ...EXAMPLE_CASES.LUG_200X100, attachmentAngle: 90 }),
  EDGE_UNNAMED: fromCase({ ...DEFAULT_CASE, attachmentName: '' }),
  EDGE_NO_LENGTH: fromCase({ ...DEFAULT_CASE, cylinderLength: '', attachmentStation: '' }),
};

export const FIXTURES = Object.entries(vessels).flatMap(([name, vessel]) => vessel.attachments
  .map((_, i) => ({ name: vessel.attachments.length > 1 ? `${name} #${i}` : name, model: { ...vessel, active: i } })));
