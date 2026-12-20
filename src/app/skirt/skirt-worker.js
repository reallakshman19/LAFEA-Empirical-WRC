/**
 * Web Worker: solves the vessel skirt's axisymmetric FE (skirt-fe.js) off the main thread, one mesh level a message.
 * In: { input, level }. Out: { ok: true, result } or { ok: false, error } (a plain sentence).
 */
import { skirtFeSpec, solveSkirtFe } from './skirt-fe.js';

self.onmessage = (event) => {
  try {
    const { input, level } = event.data;
    self.postMessage({ ok: true, result: solveSkirtFe(skirtFeSpec(input), { level }) });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
