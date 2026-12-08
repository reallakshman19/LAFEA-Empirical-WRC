/**
 * Shared drawing step K2: undo and redo (decision 21, docs/SHARED-DRAWING-PLAN.md).
 *
 * An undo stack of snapshots. A snapshot is an opaque string (the panel's inputs as JSON): this file never reads
 * it, so the WRC side and, later, the LAFEA side each keep their own stack of their own model. Pure: no DOM.
 *
 * - record(snapshot, key): a new step, unless the snapshot is the present one. Steps recorded one after another
 *   with the same key are one step (each keystroke in a box is not its own step); seal() ends that run, as
 *   leaving the box does. A run that ends where it started is no step. A new step drops whatever could be
 *   redone.
 * - undo() and redo() return the snapshot to go back to, or null when there is none.
 * - At most `limit` steps are kept; the oldest go first.
 */
export function createHistory(initial, { limit = 100 } = {}) {
  let past = [];
  let present = initial;
  let future = [];
  let lastKey = null;
  return {
    record(snapshot, key = null) {
      if (snapshot === present) return false;
      if (key !== null && key === lastKey && past.length) {
        // The same run again. Back where it started (a drag put back, a box retyped as it was): no step at all.
        if (snapshot === past[past.length - 1]) {
          present = past.pop();
          lastKey = null;
          return true;
        }
        present = snapshot;
      } else {
        past.push(present);
        if (past.length > limit) past = past.slice(past.length - limit);
        present = snapshot;
      }
      future = [];
      lastKey = key;
      return true;
    },
    /** Ends a run of same-key steps: the next record is a step of its own. */
    seal() { lastKey = null; },
    /** The present snapshot replaced without a step (what the model reads back as after an undo). */
    replace(snapshot) { present = snapshot; },
    undo() {
      if (!past.length) return null;
      future.push(present);
      present = past.pop();
      lastKey = null;
      return present;
    },
    redo() {
      if (!future.length) return null;
      past.push(present);
      present = future.pop();
      lastKey = null;
      return present;
    },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    get present() { return present; },
    get size() { return { undo: past.length, redo: future.length }; },
  };
}
