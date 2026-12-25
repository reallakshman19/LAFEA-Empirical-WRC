/**
 * Web Worker: solves a lug with its weld (lug-weld.js) off the main thread, one mesh level a message.
 * In: { input, level }. Out: { ok: true, result } or { ok: false, error } (a plain sentence), as trunnion-worker.js.
 */
import { solveLugWeld } from './lug-weld.js';

self.onmessage = (event) => {
  try {
    const { input, level } = event.data;
    self.postMessage({ ok: true, result: solveLugWeld(input, { level }) });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
