/**
 * Pipe under external pressure: the pipe's own inputs, shared by the theory, the FE and the UG-28 check without any of
 * them reading another. Fields are the page kit's (src/app/ui-kit/fields.js). Pure: no DOM.
 */
import { physicalMaterialOptions } from '../../data/material-choice.js';
import { pipeChoiceFields } from '../../data/pipe-choice.js';

/** Every input of the pipe, its rings and its material: [path, label, unit, help]. */
export const EXT_PRESSURE_FIELDS = Object.freeze({
  pipe: [
    ...pipeChoiceFields('pipe').size,
    ['pipe.outsideDiameter', 'Pipe outside diameter', 'mm', ''],
    ['pipe.wall', 'Pipe nominal wall', 'mm', 'Mill tolerance and corrosion are taken off it.'],
    ['pipe.millTolerance', 'Mill tolerance', '%', 'Per cent of the nominal wall (12.5 % for most seamless pipe, which is the start here). Type 0 for a wall that is already the least it can be.'],
    ['pipe.corrosionAllowance', 'Corrosion allowance', 'mm', ''],
  ],
  rings: [
    ['rings.spacing', 'Length between the rings L', 'mm', 'Between the stiffening rings, flanges or ends that hold the pipe round. For a pipe with no rings, its whole length between such ends.'],
  ],
  material: [
    ['material.composition', 'Material', '', '', { kind: 'select', required: false, options: physicalMaterialOptions() }],
    ['material.E', 'Elastic modulus E', 'MPa', 'At the design temperature below. The start, 200,000 MPa, is a round value for steel, not from a code table. The theory and the FE use it. UG-28 asks for its material chart\'s own E: the check has that for CS-2, and uses this one otherwise.'],
    ['material.nu', 'Poisson\'s ratio ν', '', ''],
  ],
});
