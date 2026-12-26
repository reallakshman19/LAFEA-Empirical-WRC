/**
 * Web Worker: solves the pipe shoe with its weld (shoe-fe.js `weldLink`) off the main thread, one mesh level a message, for the fatigue screen.
 * In: { input, level }. Out: { ok: true, result } or { ok: false, error } (a plain sentence).
 */
import { SHOE_WELD_RIGID, solveShoeFe } from './shoe-fe.js';

self.onmessage = (event) => {
  try {
    const { input, level } = event.data;
    self.postMessage({ ok: true, result: solveShoeFe(input, { level, weldLink: SHOE_WELD_RIGID }) });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
