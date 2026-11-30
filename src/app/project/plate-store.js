/**
 * Where the LAFEA plate form keeps its inputs in this browser. Shared by the plate form (lafea-view.js, loaded
 * with the LAFEA tab) and the project file (Phase 6), so a project can be saved or opened without loading the
 * LAFEA workbench. Plain data only: no import of the plate model or the FE core.
 */
export const PLATE_STORAGE_KEY = 'lafea-emp-app/lafea-plate';

/** The stored plate inputs, or null when the form was never used (or storage is unavailable). */
export function readStoredPlate() {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(PLATE_STORAGE_KEY) ?? 'null');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Store plate inputs; null clears them, so the form opens on its default (the Kt example). */
export function writeStoredPlate(plate) {
  try {
    if (plate) globalThis.localStorage?.setItem(PLATE_STORAGE_KEY, JSON.stringify(plate));
    else globalThis.localStorage?.removeItem(PLATE_STORAGE_KEY);
  } catch { /* storage optional */ }
}
