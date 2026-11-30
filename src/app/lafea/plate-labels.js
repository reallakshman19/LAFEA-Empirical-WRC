/**
 * The plate form's edge names, supports and result quantities, as plain data. Kept apart from lafea-plate.js
 * (which imports the FE core) so the project report can label a plate without loading the LAFEA workbench.
 */
export const PLATE_EDGES = Object.freeze(['LEFT', 'RIGHT', 'BOTTOM', 'TOP']);
export const PLATE_SUPPORTS = Object.freeze({
  FREE: 'Free',
  FIXED: 'Fixed (ux = uy = 0)',
  ROLLER_X: 'Roller: ux = 0 (slides along y)',
  ROLLER_Y: 'Roller: uy = 0 (slides along x)',
});
export const PLATE_PROBE_QUANTITIES = Object.freeze({
  PRINCIPAL_MAXIMUM: { label: 'Maximum principal stress', units: 'MPa' },
  VON_MISES: { label: 'Von Mises stress', units: 'MPa' },
  STRESS_SIGMA_X: { label: 'σx', units: 'MPa' },
  STRESS_SIGMA_Y: { label: 'σy', units: 'MPa' },
  DISPLACEMENT_X: { label: 'Displacement ux', units: 'mm' },
  DISPLACEMENT_Y: { label: 'Displacement uy', units: 'mm' },
  DISPLACEMENT_MAGNITUDE: { label: 'Displacement (total)', units: 'mm' },
});
