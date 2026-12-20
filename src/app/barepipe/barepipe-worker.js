/**
 * Web Worker: solves the bare pipe's shell FE (barepipe-fe.js) off the main thread, one mesh level a message.
 * In: { input, level }. Out: { ok: true, result } or { ok: false, error } (a plain sentence).
 */
import { barePipeFeSpec, solveBarePipeFe } from './barepipe-fe.js';

self.onmessage = (event) => {
  try {
    const { input, level } = event.data;
    self.postMessage({ ok: true, result: solveBarePipeFe(barePipeFeSpec(input), { level }) });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
