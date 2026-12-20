/**
 * Web Worker: the pipe's buckling under external pressure (extpressure-fe.js) off the main thread, one mesh level a
 * message. In: { input, level, E, nu }. Out: { ok: true, result } (the lowest over the lobes tried) or { ok: false,
 * error } (a plain sentence).
 */
import { extPressureFeSpec, findBucklingPressure } from './extpressure-fe.js';

self.onmessage = (event) => {
  try {
    const { input, level, E, nu } = event.data;
    self.postMessage({ ok: true, result: findBucklingPressure(extPressureFeSpec(input), { level, elasticModulus: E, poissonRatio: nu }) });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
