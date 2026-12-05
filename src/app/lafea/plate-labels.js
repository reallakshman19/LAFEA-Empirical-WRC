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
/** Phase 8.3 (decision 15): plane stress (thin plate, σz = 0) or plane strain (εz = 0, σz = ν(σx + σy)). */
export const PLATE_FORMULATIONS = Object.freeze({
  PLANE_STRESS: 'Plane stress (thin plate, σz = 0)',
  PLANE_STRAIN: 'Plane strain (thick or long body, εz = 0)',
});
export const PLATE_PROBE_QUANTITIES = Object.freeze({
  PRINCIPAL_MAXIMUM: { label: 'Maximum principal stress', units: 'MPa' },
  VON_MISES: { label: 'Von Mises stress', units: 'MPa' },
  STRESS_SIGMA_X: { label: 'σx', units: 'MPa' },
  STRESS_SIGMA_Y: { label: 'σy', units: 'MPa' },
  STRESS_SIGMA_Z: { label: 'σz (plane strain only)', units: 'MPa' },
  DISPLACEMENT_X: { label: 'Displacement ux', units: 'mm' },
  DISPLACEMENT_Y: { label: 'Displacement uy', units: 'mm' },
  DISPLACEMENT_MAGNITUDE: { label: 'Displacement (total)', units: 'mm' },
});
