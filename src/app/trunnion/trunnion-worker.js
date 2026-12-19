/**
 * Web Worker: solves the pipe trunnion's shell FE (trunnion-fe.js) off the main thread, one mesh level a message.
 * In: { input, level }. Out: { ok: true, result } or { ok: false, error } (a plain sentence).
 */
import { solveTrunnionFe } from './trunnion-fe.js';

self.onmessage = (event) => {
  try {
    const { input, level } = event.data;
    self.postMessage({ ok: true, result: solveTrunnionFe(input, { level }) });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
