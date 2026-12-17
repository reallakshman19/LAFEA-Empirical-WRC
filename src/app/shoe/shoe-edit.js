/**
 * Decision 25, batch 3b: editing a shoe's plates on the plan view, and undo. Pure: no DOM.
 *
 * Plates are those of shoe-model.js ({ id, kind, x, y, length, thickness, faces }), in mm, x along the pipe and y
 * around it. Every function returns new plates and never changes its input. Moves snap to a grid (5 mm unless told
 * otherwise; 0 for none).
 */
export const SNAP_MM = 5;
export const NEW_PLATE = Object.freeze({ web: Object.freeze({ length: 200, thickness: 10 }), gusset: Object.freeze({ length: 120, thickness: 10 }) });

const snapTo = (v, snap) => (snap > 0 ? Math.round(v / snap) * snap : v);
const copy = (plates) => plates.map((p) => ({ ...p }));

/** Editable copies of plates, each with a unique id. */
export function editablePlates(plates) {
  const seen = new Set();
  return plates.map((p, i) => {
    let id = String(p.id ?? `plate-${i + 1}`);
    while (seen.has(id)) id = `${id}-${i + 1}`;
    seen.add(id);
    return { id, kind: p.kind, x: p.x, y: p.y, length: p.length, thickness: p.thickness, faces: p.faces ?? 'line' };
  });
}

/** Move one plate by (dx, dy), its new centre snapped to the grid. */
export function movePlate(plates, id, dx, dy, { snap = SNAP_MM } = {}) {
  return copy(plates).map((p) => (p.id === id
    ? { ...p, x: snapTo(Number(p.x) + dx, snap), y: snapTo(Number(p.y) + dy, snap) }
    : p));
}

/** Change some of one plate's values. */
export function updatePlate(plates, id, patch) {
  return copy(plates).map((p) => (p.id === id ? { ...p, ...patch, id: p.id } : p));
}

/** A new web or gusset at `at` (default: the middle of the others), with a fresh id. */
export function addPlate(plates, kind, at = null) {
  const k = kind === 'gusset' ? 'gusset' : 'web';
  const xs = plates.map((p) => Number(p.x)).filter(Number.isFinite);
  const ys = plates.map((p) => Number(p.y)).filter(Number.isFinite);
  const mid = (v) => (v.length ? (Math.min(...v) + Math.max(...v)) / 2 : 0);
  let n = plates.length + 1;
  const ids = new Set(plates.map((p) => p.id));
  while (ids.has(`${k}-${n}`)) n += 1;
  const plate = { id: `${k}-${n}`, kind: k, x: at?.x ?? mid(xs), y: at?.y ?? mid(ys), ...NEW_PLATE[k], faces: 'line' };
  return { plates: [...copy(plates), plate], id: plate.id };
}

/** Take one plate away. */
export const removePlate = (plates, id) => copy(plates).filter((p) => p.id !== id);

/**
 * Undo and redo of whole states. `record(before, key)` is called before a change with the state before it: a change
 * with the same key as the last one (typing in one field, one drag) joins its step instead of making a new one.
 * `undo(current)` and `redo(current)` return the state to show, or null when there is none.
 */
export function createHistory({ limit = 100 } = {}) {
  const past = [];
  const future = [];
  let lastKey = null;
  const clone = (v) => JSON.parse(JSON.stringify(v));
  return {
    record(before, key = null) {
      if (key !== null && key === lastKey) return;
      past.push(clone(before));
      if (past.length > limit) past.shift();
      future.length = 0;
      lastKey = key;
    },
    /** Ends the current step: the next change makes a new one even with the same key. */
    seal() { lastKey = null; },
    undo(current) {
      if (!past.length) return null;
      future.push(clone(current));
      lastKey = null;
      return past.pop();
    },
    redo(current) {
      if (!future.length) return null;
      past.push(clone(current));
      lastKey = null;
      return future.pop();
    },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
  };
}
